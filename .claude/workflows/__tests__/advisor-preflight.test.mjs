import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { cli, git, makeRepo } from './fixtures/autonomous/repo.mjs'

const preflight = (cwd, ...args) => cli(cwd, 'advisor-preflight.mjs', ...args)
const sha = cwd => git(cwd, 'rev-parse', 'origin/dev')

test('a missing milestones directory means zero sessions', t => {
  const { cwd } = makeRepo(t)
  const result = preflight(cwd, sha(cwd))
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).sessions, [])
})

test('recorded sessions are listed by directory name', t => {
  const { cwd } = makeRepo(t)
  cli(cwd, 'milestone.mjs', 'approve', 'first', 'design.md', 'build')
  assert.deepEqual(JSON.parse(preflight(cwd, sha(cwd)).stdout).sessions, ['first'])
})

test('an unreadable milestones path is an explicit error', t => {
  const { cwd } = makeRepo(t)
  mkdirSync(join(cwd, '.git', 'orchestrai'))
  writeFileSync(join(cwd, '.git', 'orchestrai', 'milestones'), 'not a directory')
  const result = preflight(cwd, sha(cwd))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /milestones/)
})

test('a missing integration commit argument is refused', t => {
  const { cwd } = makeRepo(t)
  assert.equal(preflight(cwd).status, 1)
})

const plans = 'docs/superpowers/plans/'
const planText = outcome => '# Plan\n' + (outcome ? '\n## Outcome\n\nDone.\n' : '')
const legacy = cwd => {
  const result = preflight(cwd, sha(cwd))
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout).legacy
}
const empty = { staleRecords: [], reviewedUnmerged: [], unmergedBranches: [] }

function commitFiles(cwd, files, message) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(cwd, path, '..'), { recursive: true })
    writeFileSync(join(cwd, path), text)
    git(cwd, 'add', path)
  }
  git(cwd, 'commit', '-m', message)
}

function planBranch(cwd, slug, { outcome = false, files = [] } = {}) {
  git(cwd, 'checkout', '-q', '-b', 'plan/' + slug, 'dev')
  commitFiles(cwd, Object.fromEntries(files.map(name => [plans + name, planText(outcome)])), 'Plan ' + slug)
  git(cwd, 'push', '-q', '-u', 'origin', 'plan/' + slug)
  git(cwd, 'checkout', '-q', 'main')
  return git(cwd, 'rev-parse', 'plan/' + slug)
}

test('reviewed unmerged branch', t => {
  const { cwd } = makeRepo(t)
  const tip = planBranch(cwd, 'alpha', { outcome: true, files: ['2026-01-01-alpha.md'] })
  assert.deepEqual(legacy(cwd), {
    ...empty, reviewedUnmerged: [{ branch: 'plan/alpha', tip, plan: plans + '2026-01-01-alpha.md' }]
  })
})

test('unmerged branch without Outcome', t => {
  const { cwd } = makeRepo(t)
  const tip = planBranch(cwd, 'beta', { files: ['2026-01-01-beta.md'] })
  assert.deepEqual(legacy(cwd), {
    ...empty, unmergedBranches: [{ branch: 'plan/beta', tip, ambiguousPlan: false }]
  })
})

test('two matching plan files', t => {
  const { cwd } = makeRepo(t)
  const tip = planBranch(cwd, 'gamma', { outcome: true, files: ['2026-01-01-gamma.md', '2026-01-02-gamma.md'] })
  assert.deepEqual(legacy(cwd), {
    ...empty, unmergedBranches: [{ branch: 'plan/gamma', tip, ambiguousPlan: true }]
  })
})

test('merged branch is not listed', t => {
  const { cwd } = makeRepo(t)
  planBranch(cwd, 'delta', { outcome: true, files: ['2026-01-01-delta.md'] })
  git(cwd, 'checkout', '-q', 'dev')
  git(cwd, 'merge', '-q', '--no-ff', '--no-edit', 'plan/delta')
  git(cwd, 'push', '-q', 'origin', 'dev')
  git(cwd, 'checkout', '-q', 'main')
  assert.deepEqual(legacy(cwd), empty)
})

test('branch deleted on origin', t => {
  const { cwd, origin } = makeRepo(t)
  planBranch(cwd, 'eps', { files: ['2026-01-01-eps.md'] })
  git(cwd, 'fetch', '-q', 'origin')
  git(origin, 'update-ref', '-d', 'refs/heads/plan/eps')
  assert.deepEqual(legacy(cwd), empty)
  git(cwd, 'rev-parse', '--verify', 'refs/remotes/origin/plan/eps')
})

function runningRecord(cwd, outcome) {
  git(cwd, 'checkout', '-q', 'dev')
  commitFiles(cwd, {
    'docs/milestone.md': '# Milestone\n\n1. [Eta](superpowers/plans/2026-01-01-eta.md).\n' +
      '2. [Zeta (running)](superpowers/plans/2026-01-01-zeta.md).\n',
    [plans + '2026-01-01-zeta.md']: planText(outcome)
  }, 'Record zeta')
  git(cwd, 'push', '-q', 'origin', 'dev')
  git(cwd, 'checkout', '-q', 'main')
  git(cwd, 'fetch', '-q', 'origin')
}

test('stale record', t => {
  const { cwd } = makeRepo(t)
  runningRecord(cwd, true)
  assert.deepEqual(legacy(cwd), {
    ...empty, staleRecords: [{ plan: plans + '2026-01-01-zeta.md', branch: null }]
  })
})

test('running record without Outcome', t => {
  const { cwd } = makeRepo(t)
  runningRecord(cwd, false)
  assert.deepEqual(legacy(cwd), empty)
})

test('session plan branches are left out', t => {
  const { cwd } = makeRepo(t)
  const accept = (...args) => {
    const result = cli(cwd, 'milestone.mjs', ...args)
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  accept('approve', 'first', 'design.md', 'build')
  const { owner } = accept('claim', 'first')
  const { worktree, branch } = accept('plan-start', 'first', owner, 'build').activePlan
  git(worktree, 'add', '-A')
  git(worktree, 'commit', '-m', 'Plan work')
  git(worktree, 'push', '-q', 'origin', branch)
  assert.deepEqual(legacy(cwd), empty)
})

test('failed remote lookup', t => {
  const { cwd, root } = makeRepo(t)
  git(cwd, 'remote', 'set-url', 'origin', join(root, 'missing.git'))
  const result = preflight(cwd, sha(cwd))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /remote lookup failed/)
})
