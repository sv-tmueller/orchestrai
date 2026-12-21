import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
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
