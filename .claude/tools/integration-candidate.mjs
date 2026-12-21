import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { commonDir, git, lock, topLevel, withMilestone } from './milestone.mjs'

const head = worktree => git(worktree, 'rev-parse', '--verify', 'HEAD')
const status = (worktree, ...args) =>
  git(worktree, 'status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none', ...args)
const branchRef = worktree => git(worktree, 'symbolic-ref', '--quiet', 'HEAD')
const branch = worktree => git(worktree, 'branch', '--show-current')

function ancestor(cwd, older, newer) {
  const result = spawnSync('git', ['merge-base', '--is-ancestor', older, newer], {
    cwd,
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1' },
    encoding: 'utf8'
  })
  if (result.status === 0) return true
  if (result.status === 1) return false
  throw new Error('cannot verify ancestry: ' + (result.stderr || result.error?.message))
}

function fetch(cwd) {
  git(cwd, 'fetch', '--no-tags', '--no-recurse-submodules', 'origin')
}

function candidateWorktree(dir, token) {
  if (!/^[a-f0-9-]{36}$/.test(token)) throw new Error('invalid candidate worktree token')
  return join(dir, 'candidate-' + token)
}

function proveCheckout(cwd, worktree) {
  if (!lstatSync(worktree).isDirectory() || topLevel(worktree) !== worktree ||
      commonDir(worktree) !== commonDir(cwd)) {
    throw new Error('recorded worktree is no longer owned: ' + worktree)
  }
}

function proveCandidate(cwd, dir, candidate) {
  const worktree = candidateWorktree(dir, candidate.token)
  proveCheckout(cwd, worktree)
  if (head(worktree) !== candidate.sha || branch(worktree) ||
      git(worktree, 'rev-list', '--parents', '-1', 'HEAD') !==
      [candidate.sha, candidate.base, candidate.source].join(' ')) {
    throw new Error('recorded candidate changed: ' + worktree)
  }
  return worktree
}

function idle(worktree) {
  const markers = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'REBASE_HEAD',
    'BISECT_LOG', 'rebase-merge', 'rebase-apply', 'sequencer', 'index.lock']
  return !markers.some(marker => existsSync(
    git(worktree, 'rev-parse', '--path-format=absolute', '--git-path', marker)))
}

function requireClean(worktree, ...args) {
  if (!idle(worktree) || status(worktree, ...args)) {
    throw new Error('worktree is dirty or busy: ' + worktree)
  }
}

function requireComplete(state) {
  if (!['complete', 'integrated'].includes(state.step) || !state.completedTip ||
      state.completedTip !== state.milestoneTip || state.activePlan || state.pendingMerge ||
      !state.expectedPlans?.length || state.plans.length !== state.expectedPlans.length ||
      state.plans.some((plan, index) => plan.name !== state.expectedPlans[index] || plan.reviewed !== 'pass') ||
      state.plans.at(-1).mergedSha !== state.completedTip) {
    throw new Error('expected a completed milestone with passing reviews')
  }
}

function buildCandidate(cwd, { state, dir, save }, base) {
  requireClean(state.worktree)
  const candidate = { token: randomUUID(), base, source: state.completedTip }
  const worktree = candidateWorktree(dir, candidate.token)
  state.integrationCandidates ??= []
  state.integrationCandidates.push(candidate)
  save()
  git(cwd, 'worktree', 'add', '--detach', worktree, base)
  git(worktree, '-c', 'rerere.enabled=false', 'merge', '--no-ff', '--no-edit', candidate.source)
  candidate.sha = head(worktree)
  proveCandidate(cwd, dir, candidate)
  requireClean(worktree, '--ignored')
  save()
  return { candidate, worktree }
}

function cleanup(cwd, { state, dir }) {
  const removed = []
  const retained = []
  const current = topLevel(cwd)
  function remove(worktree, prove) {
    if (!existsSync(worktree)) return
    try {
      if (worktree === current) throw new Error('worktree is running this operation')
      prove()
      requireClean(worktree, '--ignored')
      git(cwd, 'worktree', 'remove', '--', worktree)
      removed.push(worktree)
    } catch (error) {
      retained.push({ worktree, reason: error.message })
    }
  }

  for (const candidate of state.integrationCandidates) {
    const worktree = candidateWorktree(dir, candidate.token)
    remove(worktree, () => proveCandidate(cwd, dir, candidate))
  }
  for (const plan of state.plans) {
    const worktree = join(dir, 'plan-' + plan.name)
    remove(worktree, () => {
      proveCheckout(cwd, worktree)
      if (plan.worktree !== worktree || branchRef(worktree) !== 'refs/heads/plan/' + state.id + '/' + plan.name ||
          head(worktree) !== plan.reviewedSha) {
        throw new Error('recorded plan worktree changed')
      }
    })
  }
  remove(state.worktree, () => {
    proveCheckout(cwd, state.worktree)
    if (branchRef(state.worktree) !== 'refs/heads/' + state.branch || head(state.worktree) !== state.completedTip) {
      throw new Error('recorded milestone worktree changed')
    }
  })
  return { removed, retained }
}

function complete(cwd, session, candidate, verifiedTip) {
  const { state, save } = session
  state.integrationResult = {
    id: state.id, branch: state.integrationBranch, base: candidate.base,
    candidate: candidate.sha, source: candidate.source, checks: candidate.checks, verifiedTip
  }
  state.step = 'integrated'
  save()
  return { ...state.integrationResult, cleanup: cleanup(cwd, session) }
}

function runChecks(worktree, [program, ...args]) {
  try {
    execFileSync(program, args, { cwd: worktree, stdio: ['ignore', 2, 2] })
  } catch (error) {
    throw new Error('project checks failed: ' + error.message)
  }
}

function publish(cwd, session, argv) {
  const { state, dir, save, refresh } = session
  requireComplete(state)
  const destination = session.target.branch
  if (destination !== 'dev' && destination !== 'next') throw new Error('refusing integration branch ' + destination)
  let target = session.target
  const recorded = state.integrationCandidates ?? []
  for (const candidate of recorded) {
    if (candidate.checks && candidate.source === state.completedTip &&
        ancestor(cwd, candidate.sha, target.sha)) {
      return complete(cwd, session, candidate, target.sha)
    }
  }
  if (state.integrationResult) throw new Error('previously verified candidate is missing from origin')

  for (let attempt = 0; attempt < 3; attempt++) {
    if (!ancestor(cwd, state.integrationBase, target.sha)) {
      throw new Error('integration history changed since milestone approval')
    }
    const { candidate, worktree } = buildCandidate(cwd, session, target.sha)
    runChecks(worktree, argv)
    proveCandidate(cwd, dir, candidate)
    requireClean(worktree, '--ignored')
    fetch(cwd)
    target = refresh()
    requireClean(state.worktree)
    if (target.sha !== candidate.base) continue

    candidate.checks = { argv, status: 'pass' }
    save()
    let pushError
    try {
      git(cwd, 'push', '--no-follow-tags', '--no-mirror', '--recurse-submodules=no', 'origin',
        candidate.sha + ':refs/heads/' + destination)
    } catch (error) {
      pushError = error
    }
    fetch(cwd)
    target = refresh()
    if (ancestor(cwd, candidate.sha, target.sha)) {
      return complete(cwd, session, candidate, target.sha)
    }
    if (target.sha === candidate.base) throw pushError ?? new Error('origin does not contain the candidate')
  }
  throw new Error('integration tip kept changing; retry when it is stable')
}

function run(cwd, [command, id, owner, separator, ...argv]) {
  if (command !== 'integrate' || separator !== '--' || !argv[0]) {
    throw new Error('expected integrate <id> <owner> -- <program> [args...]')
  }
  return lock(join(commonDir(cwd), 'orchestrai'), () => {
    fetch(cwd)
    return withMilestone(cwd, id, owner, session => publish(cwd, session, argv))
  }, 'integration.lock')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(run(process.cwd(), process.argv.slice(2))))
  } catch (error) {
    console.error('integration candidate: ' + error.message)
    process.exitCode = 1
  }
}
