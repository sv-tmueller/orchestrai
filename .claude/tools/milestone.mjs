import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveGitWorkflow } from './integration-branch.mjs'

function gitBytes(cwd, ...args) {
  try {
    return execFileSync('git', args, {
      cwd,
      env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    })
  } catch (error) {
    throw new Error('git ' + args[0] + ' failed: ' + (error.stderr?.toString().trim() || error.stdout?.toString().trim() || error.message))
  }
}

export function git(cwd, ...args) {
  return gitBytes(cwd, ...args).toString().trimEnd()
}

function slug(value) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value ?? '')) {
    throw new Error('expected a lowercase slug')
  }
  return value
}

export const topLevel = cwd => realpathSync(git(cwd, 'rev-parse', '--show-toplevel'))
export const commonDir = cwd => realpathSync(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'))
const currentBranch = cwd => git(cwd, 'symbolic-ref', '--short', 'HEAD')
const tip = cwd => git(cwd, 'rev-parse', '--verify', 'HEAD')

function designBytes(root, path) {
  const full = resolve(root, path)
  const inside = relative(root, full)
  if (path !== inside || isAbsolute(path) || !inside || inside === '..' || inside.startsWith('..' + sep) ||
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
      state.worktree !== join(dir, 'worktree')) {
    throw new Error('recorded milestone worktree or branch changed')
  }
  if (!state.integrationResult &&
      (topLevel(state.worktree) !== state.worktree || commonDir(state.worktree) !== commonDir(cwd) ||
      currentBranch(state.worktree) !== state.branch || !validMilestoneTip(state))) {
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

function validMilestoneTip(state) {
  const head = tip(state.worktree)
  if (head === state.milestoneTip) return true
  const pending = state.pendingMerge
  if (!pending) return false
  const parents = git(state.worktree, 'rev-list', '--parents', '-1', head)
  return parents === [head, state.milestoneTip, pending.reviewedSha].join(' ') &&
    git(state.worktree, 'rev-parse', head + '^{tree}') === pending.tree
}

export function lock(dir, action, name = 'operation.lock') {
  const path = join(dir, name)
  try {
    writeFileSync(path, '', { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(name + ' is locked')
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
    return action({ state, dir, target, refresh: () => validate(cwd, id, dir, state), save: () => save(dir, state) })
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
  if (design === manifestPath(id)) throw new Error('design and milestone manifest must use separate files')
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

const manifestPath = id => 'docs/milestones/' + id + '.md'

function manifest(state) {
  return Buffer.from([
    '# ' + state.id, '', 'Design: `' + state.design + '`', '', 'Plans', '',
    ...state.expectedPlans.map(plan => '- ' + plan), ''
  ].join('\n'))
}

function clean(cwd) {
  if (git(cwd, 'status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none')) {
    throw new Error('worktree is dirty: ' + cwd)
  }
}

function ensurePlanWorktree(state, plan) {
  if (topLevel(plan.worktree) !== plan.worktree || commonDir(plan.worktree) !== commonDir(state.worktree) ||
      currentBranch(plan.worktree) !== plan.branch) {
    throw new Error('recorded plan worktree or branch changed')
  }
}

function putPlanFile(worktree, path, bytes) {
  const parts = path.split(sep)
  const name = parts.pop()
  let dir = worktree
  for (const part of parts) {
    dir = join(dir, part)
    if (!existsSync(dir)) mkdirSync(dir)
    if (!lstatSync(dir).isDirectory()) throw new Error('plan file path is not a directory: ' + dir)
  }
  const file = join(dir, name)
  if (!existsSync(file)) {
    writeFileSync(file, bytes, { flag: 'wx' })
  } else if (!lstatSync(file).isFile() || !readFileSync(file).equals(bytes)) {
    throw new Error('plan file differs from the approved contents: ' + path)
  }
}

function startPlan({ state, dir, save }, name) {
  slug(name)
  const expected = state.expectedPlans[state.plans.length]
  if (!expected) throw new Error('all plans are already complete')
  if (name !== expected) throw new Error('expected plan ' + expected)
  clean(state.worktree)
  if (state.pendingMerge) throw new Error('resume the recorded plan finish')
  if (!state.activePlan) {
    state.activePlan = {
      name, branch: 'plan/' + state.id + '/' + name, worktree: join(dir, 'plan-' + name),
      base: state.milestoneTip
    }
    state.step = 'starting-plan'
    save()
  }
  const plan = state.activePlan
  if (state.step === 'starting-plan' && !existsSync(plan.worktree)) {
    git(state.worktree, 'worktree', 'add', '-b', plan.branch, plan.worktree, plan.base)
  }
  ensurePlanWorktree(state, plan)
  if (state.step === 'starting-plan') {
    if (tip(plan.worktree) !== plan.base) throw new Error('starting plan tip differs from its base')
    putPlanFile(plan.worktree, state.design, Buffer.from(state.designBytes, 'base64'))
    putPlanFile(plan.worktree, manifestPath(state.id), manifest(state))
    state.step = 'working-plan'
    save()
  }
  return publicState(state)
}

function committedFile(worktree, sha, path) {
  const entry = git(worktree, 'ls-tree', '--full-tree', '-z', sha, '--', path)
  const match = /^(100644|100755) blob ([a-f0-9]+)\t/.exec(entry)
  return match ? gitBytes(worktree, 'cat-file', 'blob', match[2]) : undefined
}

function verifyReview(state, plan, reviewedSha, outcome, review) {
  if (review !== 'pass') throw new Error('explicit passing review is required')
  if (tip(plan.worktree) !== reviewedSha || reviewedSha === plan.base) {
    throw new Error('reviewed SHA must be the exact plan tip after its base')
  }
  clean(plan.worktree)
  git(plan.worktree, 'merge-base', '--is-ancestor', plan.base, reviewedSha)
  const design = committedFile(plan.worktree, reviewedSha, state.design)
  if (design?.toString('base64') !== state.designBytes) throw new Error('design changed or is missing from plan')
  const record = committedFile(plan.worktree, reviewedSha, manifestPath(state.id))
  if (!record?.equals(manifest(state))) throw new Error('milestone manifest changed or is missing from plan')
  if (!/^docs\/superpowers\/plans\/[a-z0-9-]+\.md$/.test(outcome)) {
    throw new Error('expected an Outcome in docs/superpowers/plans')
  }
  const notes = committedFile(plan.worktree, reviewedSha, outcome)
  const old = committedFile(plan.worktree, plan.base, outcome)
  if (!notes || notes.equals(old ?? Buffer.alloc(0)) ||
      !/^## Outcome[ \t]*\r?\n(?:[ \t]*\r?\n)*[^#\s]/m.test(notes.toString())) {
    throw new Error('expected a committed Outcome for this plan')
  }
}

function finishPlan({ state, save }, name, reviewedSha, outcome, review) {
  const plan = state.activePlan
  if (!plan || plan.name !== name || !['working-plan', 'merging-plan'].includes(state.step)) {
    throw new Error('no matching active plan')
  }
  ensurePlanWorktree(state, plan)
  verifyReview(state, plan, reviewedSha, outcome, review)
  clean(state.worktree)
  if (state.pendingMerge) {
    if (state.pendingMerge.reviewedSha !== reviewedSha || state.pendingMerge.outcome !== outcome) {
      throw new Error('review evidence differs from the recorded merge')
    }
  } else {
    const tree = git(plan.worktree, 'rev-parse', reviewedSha + '^{tree}')
    state.pendingMerge = { reviewedSha, outcome, tree }
    state.step = 'merging-plan'
    save()
  }
  if (tip(state.worktree) === state.milestoneTip) {
    git(state.worktree, 'merge', '--no-ff', '--no-edit', reviewedSha)
  }
  clean(state.worktree)
  const mergedSha = tip(state.worktree)
  if (mergedSha === state.milestoneTip || !validMilestoneTip(state)) {
    throw new Error('merge result differs from the recorded plan')
  }
  state.plans.push({ ...plan, ...state.pendingMerge, reviewed: 'pass', mergedSha })
  state.milestoneTip = mergedSha
  delete state.activePlan
  delete state.pendingMerge
  state.step = 'between-plans'
  if (state.plans.length === state.expectedPlans.length) {
    state.completedTip = mergedSha
    state.step = 'complete'
  }
  save()
  return publicState(state)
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
  if (command === 'plan-start' && args.length === 2) {
    return withMilestone(cwd, id, args[0], session => startPlan(session, args[1]))
  }
  if (command === 'plan-finish' && args.length === 5) {
    return withMilestone(cwd, id, args[0], session => finishPlan(session, ...args.slice(1)))
  }
  throw new Error('expected approve, status, claim, pause, plan-start or plan-finish with the arguments in session.md')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(run(process.cwd(), process.argv.slice(2))))
  } catch (error) {
    console.error('milestone: ' + error.message)
    process.exitCode = 1
  }
}
