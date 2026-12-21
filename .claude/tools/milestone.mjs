import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveGitWorkflow } from './integration-branch.mjs'

export function git(cwd, ...args) {
  try {
    return execFileSync('git', args, {
      cwd,
      env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    }).toString().trimEnd()
  } catch (error) {
    throw new Error('git ' + args[0] + ' failed: ' + (error.stderr?.toString().trim() || error.message))
  }
}

function slug(value) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value ?? '')) {
    throw new Error('expected a lowercase slug')
  }
  return value
}

const topLevel = cwd => realpathSync(git(cwd, 'rev-parse', '--show-toplevel'))
const commonDir = cwd => realpathSync(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'))
const currentBranch = cwd => git(cwd, 'symbolic-ref', '--short', 'HEAD')
const tip = cwd => git(cwd, 'rev-parse', '--verify', 'HEAD')

function designBytes(root, path) {
  const full = resolve(root, path)
  const inside = relative(root, full)
  if (isAbsolute(path) || !inside || inside === '..' || inside.startsWith('..' + sep) ||
      realpathSync(full) !== full || !lstatSync(full).isFile()) {
    throw new Error('expected a regular design file in the original worktree')
  }
  return readFileSync(full)
}

function verifiedTarget(cwd) {
  const fetchUrl = git(cwd, 'remote', 'get-url', 'origin')
  const target = resolveGitWorkflow(cwd)
  if (target.workflow !== 'autonomous-v1') throw new Error('autonomous-v1 workflow is required')
  if (fetchUrl !== git(cwd, 'remote', 'get-url', 'origin')) throw new Error('origin changed')
  return { ...target, origin: fetchUrl }
}

function directory(cwd, id) {
  slug(id)
  return join(commonDir(cwd), 'orchestrai', 'milestones', id)
}

function save(dir, state) {
  const temp = join(dir, 'state-' + randomUUID())
  writeFileSync(temp, JSON.stringify(state, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  renameSync(temp, join(dir, 'state.json'))
}

function load(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
  } catch (error) {
    throw new Error('milestone approval is missing or unreadable: ' + error.message)
  }
}

function publicState(state) {
  const { designBytes, owner, ...visible } = state
  return { ...visible, claimed: owner !== undefined }
}

function validate(cwd, id, dir, state) {
  const target = verifiedTarget(cwd)
  if (target.origin !== state.origin) throw new Error('origin changed since approval')
  if (target.branch !== state.integrationBranch) throw new Error('integration branch changed since approval')
  if (state.id !== id || state.branch !== 'milestone/' + id ||
      state.worktree !== join(dir, 'worktree') || topLevel(state.worktree) !== state.worktree ||
      commonDir(state.worktree) !== commonDir(cwd) || currentBranch(state.worktree) !== state.branch ||
      tip(state.worktree) !== state.milestoneTip) {
    throw new Error('recorded milestone worktree, branch or tip changed')
  }
  if (topLevel(state.source) !== state.source || commonDir(state.source) !== commonDir(cwd)) {
    throw new Error('original approval worktree changed')
  }
  if (designBytes(state.source, state.design).toString('base64') !== state.designBytes) {
    throw new Error('design changed since approval')
  }
  return target
}

function lock(dir, action) {
  const path = join(dir, 'operation.lock')
  try {
    writeFileSync(path, '', { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('milestone operation is locked')
    if (error.code === 'ENOENT') throw new Error('milestone approval is missing')
    throw error
  }
  try {
    return action()
  } finally {
    unlinkSync(path)
  }
}

function access(cwd, id, action) {
  const dir = directory(cwd, id)
  return lock(dir, () => {
    const state = load(dir)
    const target = validate(cwd, id, dir, state)
    return action({ state, dir, target, save: () => save(dir, state) })
  })
}

export function withMilestone(cwd, id, owner, action) {
  return access(cwd, id, session => {
    if (!session.state.owner || session.state.owner !== owner) throw new Error('milestone owner does not match')
    return action(session)
  })
}

function approve(cwd, id, design, plans) {
  const dir = directory(cwd, id)
  if (plans.length === 0 || new Set(plans.map(slug)).size !== plans.length) {
    throw new Error('expected a list of unique plan slugs')
  }
  const target = verifiedTarget(cwd)
  const source = topLevel(cwd)
  const bytes = designBytes(source, design)
  mkdirSync(resolve(dir, '..'), { mode: 0o700, recursive: true })
  mkdirSync(dir, { mode: 0o700 })
  return lock(dir, () => {
    const branch = 'milestone/' + id
    const worktree = join(dir, 'worktree')
    git(cwd, 'worktree', 'add', '-b', branch, worktree, target.sha)
    const state = {
      id, source, design, designBytes: bytes.toString('base64'), origin: target.origin,
      integrationBranch: target.branch, integrationBase: target.sha,
      branch, worktree, milestoneTip: target.sha, startedAt: new Date().toISOString(),
      expectedPlans: plans, plans: [], step: 'approved'
    }
    save(dir, state)
    return publicState(state)
  })
}

function run(cwd, [command, id, ...args]) {
  if (command === 'approve' && args.length >= 2) return approve(cwd, id, args[0], args.slice(1))
  if (command === 'status' && args.length === 0) {
    return access(cwd, id, ({ state }) => publicState(state))
  }
  if (command === 'claim' && args.length === 0) {
    return access(cwd, id, ({ state, save }) => {
      if (state.owner) throw new Error('milestone is already claimed')
      state.owner = randomUUID()
      save()
      return { ...publicState(state), owner: state.owner }
    })
  }
  if (command === 'pause' && args.length === 1) {
    return withMilestone(cwd, id, args[0], ({ state, save }) => {
      delete state.owner
      save()
      return publicState(state)
    })
  }
  throw new Error('expected approve, status, claim or pause with the arguments in session.md')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(run(process.cwd(), process.argv.slice(2))))
  } catch (error) {
    console.error('milestone: ' + error.message)
    process.exitCode = 1
  }
}
