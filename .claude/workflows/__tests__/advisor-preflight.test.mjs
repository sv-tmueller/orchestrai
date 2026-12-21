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
