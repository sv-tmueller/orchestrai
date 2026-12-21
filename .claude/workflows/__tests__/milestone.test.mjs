import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { cli, git, makeRepo } from './fixtures/autonomous/repo.mjs'

const session = (cwd, ...args) => cli(cwd, 'milestone.mjs', ...args)
function accept(cwd, ...args) {
  const result = session(cwd, ...args)
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}
function refuse(cwd, message, ...args) {
  const result = session(cwd, ...args)
  assert.equal(result.status, 1)
  assert.match(result.stderr, message)
}

test('two approved milestones have separate worktrees and exclusive claims', t => {
  const { cwd, root, origin } = makeRepo(t)
  const first = accept(cwd, 'approve', 'first', 'design.md', 'build')
  const second = accept(cwd, 'approve', 'second', 'design.md', 'build')
  assert.notEqual(first.worktree, second.worktree)
  assert.equal(git(first.worktree, 'branch', '--show-current'), 'milestone/first')
  assert.equal(git(second.worktree, 'rev-parse', 'HEAD'), git(cwd, 'rev-parse', 'origin/dev'))
  const { owner } = accept(first.worktree, 'claim', 'first')
  assert.ok(accept(second.worktree, 'claim', 'second').owner)
  refuse(cwd, /already claimed/, 'claim', 'first')
  refuse(cwd, /owner/, 'pause', 'first', 'unknown')
  accept(cwd, 'pause', 'first', owner)
  assert.notEqual(accept(cwd, 'claim', 'first').owner, owner)
  const clone = join(root, 'other')
  git(root, 'clone', origin, clone)
  refuse(clone, /approval/, 'claim', 'first')
})

test('approval is bound to the design, origin and integration branch', t => {
  const { cwd, root } = makeRepo(t)
  accept(cwd, 'approve', 'first', 'design.md', 'build')
  writeFileSync(join(cwd, 'design.md'), 'Different design\n')
  refuse(cwd, /design changed/, 'claim', 'first')
  writeFileSync(join(cwd, 'design.md'), '# Approved design\n')
  const fork = join(root, 'fork.git')
  git(root, 'clone', '--bare', git(cwd, 'remote', 'get-url', 'origin'), fork)
  git(cwd, 'remote', 'set-url', 'origin', fork)
  refuse(cwd, /origin changed/, 'claim', 'first')
})

test('legacy workflows and unsafe milestone IDs are rejected', t => {
  const { cwd } = makeRepo(t, { autonomous: false })
  refuse(cwd, /autonomous-v1/, 'approve', 'first', 'design.md', 'build')
  refuse(cwd, /slug/, 'approve', '../first', 'design.md', 'build')
})

test('interrupted plans resume with exact review evidence and finish in order', t => {
  const { cwd } = makeRepo(t)
  const milestone = accept(cwd, 'approve', 'first', 'design.md', 'build', 'verify')
  const { owner } = accept(cwd, 'claim', 'first')
  refuse(cwd, /expected plan build/, 'plan-start', 'first', owner, 'verify')
  const start = accept(cwd, 'plan-start', 'first', owner, 'build')
  const worktree = start.activePlan.worktree
  const base = start.activePlan.base
  assert.equal(git(worktree, 'branch', '--show-current'), 'plan/first/build')
  assert.equal(git(worktree, 'rev-parse', 'HEAD'), base)
  assert.equal(readFileSync(join(worktree, 'design.md'), 'utf8'), '# Approved design\n')
  assert.match(readFileSync(join(worktree, 'docs/milestones/first.md'), 'utf8'), /design.md/)
  accept(worktree, 'pause', 'first', owner)
  const resumed = accept(cwd, 'claim', 'first')
  assert.deepEqual(resumed.activePlan, start.activePlan)
  assert.equal(accept(cwd, 'plan-start', 'first', resumed.owner, 'build').activePlan.worktree, worktree)

  const path = 'docs/superpowers/plans/build.md'
  mkdirSync(join(worktree, 'docs/superpowers/plans'), { recursive: true })
  writeFileSync(join(worktree, path), '# Build\n')
  git(worktree, 'add', '.')
  git(worktree, 'commit', '-m', 'Build')
  const finish = (sha, result = 'pass') =>
    ['plan-finish', 'first', resumed.owner, 'build', sha, path, result]
  const beforeOutcome = git(worktree, 'rev-parse', 'HEAD')
  refuse(cwd, /passing review/, ...finish(beforeOutcome, 'fail'))
  refuse(cwd, /Outcome/, ...finish(beforeOutcome))
  writeFileSync(join(worktree, path), '# Build\n\n## Outcome\n\nChecks passed.\n')
  git(worktree, 'commit', '-am', 'Record outcome')
  const reviewed = git(worktree, 'rev-parse', 'HEAD')
  refuse(cwd, /reviewed SHA/, ...finish(beforeOutcome))
  writeFileSync(join(worktree, 'dirty'), 'Unreviewed work')
  refuse(cwd, /dirty/, ...finish(reviewed))
  git(worktree, 'add', 'dirty')
  git(worktree, 'commit', '-m', 'Add work')
  refuse(cwd, /reviewed SHA/, ...finish(reviewed))
  writeFileSync(join(worktree, 'design.md'), '# Wider scope\n')
  git(worktree, 'add', 'design.md')
  git(worktree, 'commit', '-m', 'Change design')
  refuse(cwd, /design changed/, ...finish(git(worktree, 'rev-parse', 'HEAD')))
  git(worktree, 'revert', '--no-edit', 'HEAD')
  const finalTip = git(worktree, 'rev-parse', 'HEAD')
  const done = accept(cwd, ...finish(finalTip))
  assert.equal(done.plans[0].reviewedSha, finalTip)
  assert.equal(done.completedTip, undefined)
  assert.equal(git(milestone.worktree, 'rev-list', '--parents', '-1', 'HEAD'),
    done.milestoneTip + ' ' + base + ' ' + finalTip)

  const next = accept(cwd, 'plan-start', 'first', resumed.owner, 'verify').activePlan
  assert.equal(next.base, done.milestoneTip)
  const verifyPath = 'docs/superpowers/plans/verify.md'
  writeFileSync(join(next.worktree, verifyPath), '# Verify\n\n## Outcome\n\nVerified.\n')
  git(next.worktree, 'add', '.')
  git(next.worktree, 'commit', '-m', 'Verify')
  const complete = accept(cwd, 'plan-finish', 'first', resumed.owner, 'verify',
    git(next.worktree, 'rev-parse', 'HEAD'), verifyPath, 'pass')
  assert.equal(complete.completedTip, git(milestone.worktree, 'rev-parse', 'HEAD'))
  assert.equal(complete.plans.length, 2)
  assert.equal(accept(cwd, 'status', 'first').completedTip, complete.completedTip)
})
