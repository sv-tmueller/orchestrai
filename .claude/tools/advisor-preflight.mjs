import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join, posix } from 'node:path'
import { pathToFileURL } from 'node:url'
import { commonDir, git } from './milestone.mjs'

const plansDir = 'docs/superpowers/plans/'

function gitExit(cwd, ...args) {
  const result = spawnSync('git', args, {
    cwd, encoding: 'utf8',
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1' }
  })
  if (result.error) throw result.error
  return result
}

function sessions(cwd) {
  const dir = join(commonDir(cwd), 'orchestrai', 'milestones')
  try {
    return readdirSync(dir).sort()
  } catch (error) {
    if (error.code === 'ENOENT' && error.path === dir) return []
    throw new Error('cannot read ' + dir + ': ' + error.message)
  }
}

function liveHeads(cwd) {
  const result = gitExit(cwd, 'ls-remote', '--heads', 'origin', 'refs/heads/plan/*')
  if (result.status !== 0) throw new Error('remote lookup failed: ' + result.stderr.trim())
  const heads = new Map()
  for (const line of result.stdout.split('\n').filter(Boolean)) {
    const [tip, ref] = line.split('\t')
    if (ref.startsWith('refs/heads/plan/')) heads.set(ref.slice('refs/heads/'.length), tip)
  }
  return heads
}

function merged(cwd, tip, sha) {
  const result = gitExit(cwd, 'merge-base', '--is-ancestor', tip, sha)
  if (result.status === 0) return true
  if (result.status === 1) return false
  throw new Error('ancestry check failed for ' + tip + ': ' + result.stderr.trim())
}

function fileAt(cwd, sha, path) {
  if (!git(cwd, 'ls-tree', '--full-tree', sha, '--', path)) return undefined
  return git(cwd, 'show', sha + ':' + path)
}

const hasOutcome = text => /^## Outcome[ \t]*\r?$/m.test(text ?? '')
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function planFiles(cwd, tip, slug) {
  if (slug.includes('/')) return []
  const name = new RegExp('^\\d{4}-\\d{2}-\\d{2}-' + escape(slug) + '\\.md$')
  return git(cwd, 'ls-tree', '--name-only', tip, plansDir).split('\n')
    .filter(path => name.test(path.slice(plansDir.length)))
}

function staleRecords(cwd, sha, heads) {
  const notes = fileAt(cwd, sha, 'docs/milestone.md')
  if (notes === undefined) return []
  const records = []
  for (const line of notes.split('\n')) {
    const entry = /^\d+\.\s+\[[^\]]*\(running\)\]\(([^)]+)\)/.exec(line)
    if (!entry) continue
    const plan = posix.normalize(posix.join('docs', entry[1]))
    if (plan.startsWith('../') || !hasOutcome(fileAt(cwd, sha, plan))) continue
    const branch = 'plan/' + posix.basename(plan).replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '')
    const tip = heads.get(branch)
    if (tip === undefined || merged(cwd, tip, sha)) records.push({ plan, branch: tip === undefined ? null : branch })
  }
  return records.sort((a, b) => a.plan.localeCompare(b.plan))
}

function legacy(cwd, sha, open) {
  const heads = liveHeads(cwd)
  const reviewedUnmerged = []
  const unmergedBranches = []
  for (const [branch, tip] of [...heads].sort(([a], [b]) => a.localeCompare(b))) {
    if (open.includes(branch.split('/')[1]) && branch.split('/').length > 2) continue
    if (gitExit(cwd, 'cat-file', '-e', tip + '^{commit}').status !== 0) {
      throw new Error('remote head ' + branch + ' is not fetched')
    }
    if (merged(cwd, tip, sha)) continue
    const matches = planFiles(cwd, tip, branch.slice('plan/'.length))
    if (matches.length === 1 && hasOutcome(git(cwd, 'show', tip + ':' + matches[0]))) {
      reviewedUnmerged.push({ branch, tip, plan: matches[0] })
    } else {
      unmergedBranches.push({ branch, tip, ambiguousPlan: matches.length > 1 })
    }
  }
  return { staleRecords: staleRecords(cwd, sha, heads), reviewedUnmerged, unmergedBranches }
}

export function preflight(cwd, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new Error('expected the 40-hex integration commit')
  if (gitExit(cwd, 'cat-file', '-e', sha + '^{commit}').status !== 0) {
    throw new Error('integration commit is not fetched: ' + sha)
  }
  const open = sessions(cwd)
  return { sessions: open, legacy: legacy(cwd, sha, open) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('expected one integration commit')
    console.log(JSON.stringify(preflight(process.cwd(), process.argv[2])))
  } catch (error) {
    console.error('advisor-preflight: ' + error.message)
    process.exitCode = 1
  }
}
