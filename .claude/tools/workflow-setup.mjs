import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { git, commonDir, topLevel } from './milestone.mjs'
import { resolveWorkflow } from './integration-branch.mjs'

const declaration = '- OrchestrAI workflow: autonomous-v1'
const fullSha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/

function current(cwd) {
  const branch = git(cwd, 'symbolic-ref', '--short', 'HEAD')
  if (git(cwd, 'status', '--porcelain', '--untracked-files=all')) {
    throw new Error('setup requires a clean checkout')
  }
  return branch
}

function evidence(cwd) {
  const origin = git(cwd, 'remote', 'get-url', '--all', 'origin')
  if (!origin || /[\r\n]/.test(origin) || origin !== git(cwd, 'remote', 'get-url', '--push', '--all', 'origin')) {
    throw new Error('origin must have one matching fetch and push destination')
  }
  const lines = git(cwd, 'ls-remote', '--symref', 'origin', 'HEAD', 'refs/heads/main',
    'refs/heads/next', 'refs/heads/dev').split('\n')
  const rows = new Map()
  for (const line of lines) {
    const [sha, ref, extra] = line.split('\t')
    if (ref === 'HEAD') continue
    if (!fullSha.test(sha) || !/^refs\/heads\/(main|next|dev)$/.test(ref) || extra !== undefined || rows.has(ref)) {
      throw new Error('unexpected origin head listing')
    }
    rows.set(ref, sha)
  }
  const branch = ['dev', 'next'].filter(name => rows.has('refs/heads/' + name))
  if (branch.length > 1) throw new Error('ambiguous origin integration heads')
  const main = rows.get('refs/heads/main')
  if (!main) throw new Error('origin main is required for setup')
  if (!branch.length && (!lines.includes('ref: refs/heads/main\tHEAD') || !lines.includes(main + '\tHEAD'))) {
    throw new Error('fresh setup requires main to be the verified default branch')
  }
  const integration = branch[0] ?? 'dev'
  const base = branch.length ? rows.get('refs/heads/' + integration) : main
  if (git(cwd, 'rev-parse', '--verify', 'refs/remotes/origin/' + (branch[0] ?? 'main')) !== base) {
    throw new Error('tracking head changed; fetch origin again')
  }
  return { origin, main, branch: integration, base, fresh: branch.length === 0 }
}

function blob(cwd, sha, file) {
  const root = topLevel(cwd)
  const local = lstatSync(join(root, file), { throwIfNoEntry: false })
  if (local && !local.isFile()) throw new Error(file + ' must be a regular file')
  const entry = git(cwd, 'ls-tree', '--full-tree', sha, '--', file)
  if (!entry) {
    if (local && !git(cwd, 'ls-files', '--', file)) throw new Error(file + ' is an unrelated local file')
    return null
  }
  const match = /^(100644|100755) blob ([a-f0-9]+)\t/.exec(entry)
  if (!match) throw new Error(file + ' must be a regular file at the verified tip')
  const result = spawnSync('git', ['cat-file', 'blob', match[2]], {
    cwd, env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1' }
  })
  if (result.status !== 0) throw new Error('cannot read verified ' + file)
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(result.stdout)
  if (text.includes('\0') || text.startsWith('\ufeff')) throw new Error(file + ' must be plain UTF-8 text')
  return { text, bytes: result.stdout, mode: match[1] }
}

function inspect(cwd) {
  current(cwd)
  const target = evidence(cwd)
  if (target.fresh) return { ...target, mode: 'fresh' }
  const agents = blob(cwd, target.base, 'AGENTS.md')
  const { workflow: mode } = resolveWorkflow([{
    ref: 'refs/heads/' + target.branch, sha: target.base
  }], () => agents)
  return { ...target, mode }
}

function append(text, lines) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const separator = !text || text.endsWith(eol + eol) ? '' : text.endsWith(eol) ? eol : eol + eol
  return text + separator + lines.join(eol) + eol
}

function edits(cwd, target) {
  const before = Object.fromEntries(['AGENTS.md', 'CLAUDE.md'].map(name =>
    [name, blob(cwd, target.base, name)?.text ?? null]))
  const source = before['AGENTS.md'] ?? ''
  const agents = target.fresh ? source : source.replace(
    /^Approve the design and plan separately\.\r?\n(?=\r?\n|$)/m, '')
  const claude = before['CLAUDE.md'] ?? ''
  const restrictions = /\b(?:prohibit(?:s|ed)?|forbid(?:s|den)?|disable(?:d|s)?)\b[^.\n]*(?:advisor|orchestrai)|\b(?:never|do not|must not)\b[^.\n]*(?:use|invoke|run)\b[^.\n]*(?:advisor|orchestrai)/i
  if (restrictions.test(agents) || restrictions.test(claude)) {
    throw new Error('conflicting advisor instructions require owner review')
  }
  if (/\b(?:approve|approval|confirmation)[^.\n]*(?:plan separately|separate plan)|\b(?:separate plan confirmation|try the (?:reviewed )?build|decides? whether to keep|Thomas merges kept|Never push or merge to main or to the integration branch)\b/i.test(agents + '\n' + claude)) {
    throw new Error('conflicting legacy workflow instructions require owner review')
  }
  let updated
  if (target.fresh) {
    if (/^\s*##\s+Local flow\s*$|^\s*-\s*(?:Flow|Integration branch|OrchestrAI workflow):/m.test(agents)) {
      throw new Error('conflicting local flow declarations require owner review')
    }
    const lines = ['## Local flow', '', '- Flow: local', '- Integration branch: dev', declaration]
    const manifest = blob(cwd, target.base, 'package.json')
    if (manifest && typeof JSON.parse(manifest.text)?.scripts?.test === 'string') {
      lines.push('', '## Checks', '', 'Run `npm test`.')
    }
    updated = append(agents, lines)
  } else {
    updated = agents.replace(/(^- Integration branch: (?:next|dev))(\r?\n|$)/m,
      (_, line, eol) => line + (eol || '\n') + declaration + (eol || '\n'))
  }
  const proposed = resolveWorkflow([{ ref: 'refs/heads/' + target.branch, sha: target.base }],
    () => ({ mode: '100644', bytes: Buffer.from(updated) }))
  if (proposed.workflow !== 'autonomous-v1') {
    throw new Error('proposed workflow declaration is outside Local flow')
  }
  return Object.entries({ 'AGENTS.md': updated,
    'CLAUDE.md': /^@AGENTS\.md\r?$/m.test(claude) ? claude : append(claude, ['@AGENTS.md']) })
    .filter(([name, text]) => before[name] !== text)
    .map(([name, text]) => ({ name, before: before[name], text }))
}

function exactDiff(changes) {
  const dir = mkdtempSync(join(tmpdir(), 'orchestrai-setup-diff-'))
  try {
    mkdirSync(join(dir, 'old'))
    mkdirSync(join(dir, 'new'))
    return changes.map(({ name, before, text }) => {
      if (before !== null) writeFileSync(join(dir, 'old', name), before)
      writeFileSync(join(dir, 'new', name), text)
      const result = spawnSync('git', ['diff', '--no-index', '--no-ext-diff', '--no-textconv',
        '--no-color', '--no-prefix', '--', before === null ? '/dev/null' : 'old/' + name, 'new/' + name],
      { cwd: dir, encoding: 'utf8' })
      if (result.status !== 1) throw new Error('could not render the setup diff')
      return result.stdout
    }).join('')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function prepare(cwd, verifiedOrigin) {
  const target = inspect(cwd)
  if (verifiedOrigin !== target.origin) throw new Error('expected the exact verified origin')
  const changes = target.mode === 'autonomous-v1' ? [] : edits(cwd, target)
  const diff = exactDiff(changes)
  const token = createHash('sha256').update(JSON.stringify({ target, changes })).digest('hex')
  return { ...target, diff, token, changes }
}

function apply(cwd, verifiedOrigin, token) {
  const preview = prepare(cwd, verifiedOrigin)
  if (preview.token !== token || !preview.changes.length) throw new Error('setup preview changed')
  const branch = 'setup/orchestrai-' + token.slice(0, 12)
  if (git(cwd, 'branch', '--list', branch)) throw new Error('setup branch already exists')
  const path = mkdtempSync(join(commonDir(cwd), 'orchestrai-setup-'))
  const checkPreview = () => {
    if (prepare(cwd, verifiedOrigin).token !== token) throw new Error('setup preview changed')
  }
  checkPreview()
  git(cwd, 'worktree', 'add', '-b', branch, path, preview.base)
  for (const { name, text, before } of preview.changes) {
    const file = join(path, name)
    const stat = lstatSync(file, { throwIfNoEntry: false })
    if (before === null ? stat : !stat?.isFile()) throw new Error('unsafe setup path ' + name)
    writeFileSync(file, text, { flag: before === null ? 'wx' : 'w' })
  }
  git(path, 'add', '--', ...preview.changes.map(change => change.name))
  git(path, 'diff', '--cached', '--check')
  git(path, 'commit', '-m', 'chore: configure orchestrai workflow',
    '-m', 'Enable the approved local workflow while preserving project instructions.')
  const commit = git(path, 'rev-parse', 'HEAD')
  checkPreview()
  if (preview.fresh) {
    git(path, 'push', '--force-with-lease=refs/heads/dev:', 'origin', commit + ':refs/heads/dev')
    if (evidence(cwd).base !== commit) throw new Error('published setup tip could not be verified')
  }
  return { branch, path, commit, published: preview.fresh }
}

try {
  const [command, verifiedOrigin, token, ...extra] = process.argv.slice(2)
  const cwd = topLevel(process.cwd())
  let result
  if (command === 'inspect' && verifiedOrigin === undefined) result = inspect(cwd)
  else if (command === 'preview' && verifiedOrigin && token === undefined) {
    const { changes, ...preview } = prepare(cwd, verifiedOrigin)
    result = preview
  } else if (command === 'apply' && verifiedOrigin && token && !extra.length) {
    result = apply(cwd, verifiedOrigin, token)
  } else throw new Error('expected inspect, preview <verified-origin> or apply <verified-origin> <token>')
  console.log(JSON.stringify(result))
} catch (error) {
  console.error('workflow setup: ' + error.message)
  process.exitCode = 1
}
