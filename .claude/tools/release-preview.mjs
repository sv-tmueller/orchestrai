import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveGitWorkflow } from './integration-branch.mjs'
import { commonDir, git } from './milestone.mjs'

const milestonePath = /^docs\/milestones\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const sha = value => typeof value === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value)

function repository(cwd) {
  const fetchUrl = git(cwd, 'remote', 'get-url', '--all', 'origin')
  const pushUrl = git(cwd, 'remote', 'get-url', '--push', '--all', 'origin')
  if (!fetchUrl || /[\r\n]/.test(fetchUrl) || fetchUrl !== pushUrl) {
    throw new Error('origin must have one matching fetch and push destination')
  }
  return fetchUrl
}

function fetchTarget(cwd, expectedRepository) {
  const origin = repository(cwd)
  if (expectedRepository !== undefined && expectedRepository !== origin) {
    throw new Error('repository or tips changed; preview the release again')
  }
  if (git(cwd, 'rev-parse', '--is-shallow-repository') !== 'false' ||
      existsSync(join(commonDir(cwd), 'info', 'grafts'))) {
    throw new Error('release evidence requires complete, ungrafted history')
  }
  git(cwd, 'fetch', '--no-tags', '--no-prune', '--no-recurse-submodules', 'origin')
  const target = resolveGitWorkflow(cwd)
  if (repository(cwd) !== origin) throw new Error('origin changed during release verification')
  if (target.workflow !== 'autonomous-v1') throw new Error('autonomous-v1 workflow is required')
  return { repository: origin, branch: target.branch, base: target.mainSha, head: target.sha }
}

const lines = output => output ? output.split('\n') : []

function history(cwd, range) {
  return lines(git(cwd, 'log', '--topo-order', '--reverse', '--format=%H%x00%s', range))
    .map(row => {
      const [sha, subject] = row.split('\0')
      return { sha, subject: subject ?? '' }
    })
}

function milestoneCommits(cwd, range) {
  const milestones = new Map()
  const firstParent = lines(git(cwd, 'rev-list', '--first-parent', '--reverse', range))
  for (const commit of firstParent) {
    const [, parent, second, ...extra] = git(cwd, 'rev-list', '--parents', '-1', commit).split(' ')
    const diff = parent ?
      git(cwd, 'diff', '--name-only', '--no-renames', '-z', parent, commit, '--', 'docs/milestones') :
      git(cwd, 'diff-tree', '--root', '-r', '--no-commit-id', '--name-only', '-z', commit, '--', 'docs/milestones')
    const paths = diff.split('\0').filter(path => milestonePath.test(path))
    if (paths.length === 0) continue
    const included = second && extra.length === 0 ?
      [commit, ...lines(git(cwd, 'rev-list', parent + '..' + second))] : [commit]
    for (const path of paths) {
      if (!milestones.has(path)) milestones.set(path, new Set())
      for (const member of included) milestones.get(path).add(member)
    }
  }
  return milestones
}

function integrated(cwd, state, id, target) {
  if (state.id !== id || state.origin !== target.repository) return false
  const candidates = state.step === 'integrated' ? [state.integrationResult?.candidate] :
    state.step === 'complete' && sha(state.completedTip) && Array.isArray(state.integrationCandidates) ?
      state.integrationCandidates.filter(candidate => candidate?.source === state.completedTip &&
        candidate.checks?.status === 'pass').map(candidate => candidate.sha) : []
  return candidates.some(candidate => {
    if (!sha(candidate)) return false
    try {
      git(cwd, 'merge-base', '--is-ancestor', candidate, target.head)
      return true
    } catch {
      return false
    }
  })
}

function exclusions(cwd, target) {
  const root = join(commonDir(cwd), 'orchestrai', 'milestones')
  if (!existsSync(root)) return []
  if (!lstatSync(root).isDirectory()) throw new Error('expected a local milestone state directory')
  return readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && slug.test(entry.name))
    .map(entry => entry.name).sort()
    .filter(id => {
      try {
        const path = join(root, id, 'state.json')
        if (!lstatSync(path).isFile()) return true
        return !integrated(cwd, JSON.parse(readFileSync(path, 'utf8')), id, target)
      } catch {
        return true
      }
    })
}

export function previewRelease(cwd) {
  const target = fetchTarget(cwd)
  const range = target.base + '..' + target.head
  const commits = history(cwd, range)
  const groups = milestoneCommits(cwd, range)
  const known = new Set()
  const milestones = [...groups.keys()].sort().map(path => ({
    path, commits: commits.filter(commit => groups.get(path).has(commit.sha)).map(commit => {
      known.add(commit.sha)
      return commit.sha
    })
  }))
  return { ...target, range, milestones, commits,
    otherCommits: commits.filter(commit => !known.has(commit.sha)), excluded: exclusions(cwd, target) }
}

function approvedRecord(grant) {
  if (grant?.decision !== 'approve' || typeof grant.repository !== 'string' || !grant.repository ||
      !sha(grant.base) || !sha(grant.head) || grant.base === grant.head) {
    throw new Error('expected explicit release approval for the repository and both previewed tips')
  }
  return grant
}

export function releaseHandoff(cwd, grant) {
  if (grant?.decision === 'decline') return { status: 'declined' }
  const approval = approvedRecord(grant)
  const target = fetchTarget(cwd, approval.repository)
  if (target.base !== approval.base || target.head !== approval.head) {
    throw new Error('repository or tips changed; preview the release again')
  }
  if (!git(cwd, 'rev-list', '--max-count=1', target.base + '..' + target.head)) {
    throw new Error('there are no pending commits to release')
  }
  return { status: 'approved', ...target }
}

export function verifyRelease(cwd, grant) {
  const { repository, base, head } = approvedRecord(grant)
  const target = fetchTarget(cwd, repository)
  const firstParent = lines(git(cwd, 'rev-list', '--first-parent', '--parents', base + '..' + target.base))
  const merged = firstParent.find(row => {
    const [, left, right, ...extra] = row.split(' ')
    return left === base && right === head && extra.length === 0
  })
  if (!merged) throw new Error('no main merge commit has exactly the two approved parents')
  return { status: 'verified', repository, merge: merged.split(' ')[0], main: target.base }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, file, ...extra] = process.argv
  try {
    const cwd = process.cwd()
    let result
    if (command === 'preview' && !file) result = previewRelease(cwd)
    else if ((command === 'handoff' || command === 'verify') && file && !extra.length) {
      const grant = JSON.parse(readFileSync(file, 'utf8'))
      result = command === 'handoff' ? releaseHandoff(cwd, grant) : verifyRelease(cwd, grant)
    } else throw new Error('usage: release-preview.mjs preview | handoff <decision.json> | verify <decision.json>')
    console.log(JSON.stringify(result, null, 2))
  } catch (error) {
    console.error('release preview: ' + error.message)
    process.exitCode = 1
  }
}
