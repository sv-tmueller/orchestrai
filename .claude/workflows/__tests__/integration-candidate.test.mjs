import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { cli, git, makeRepo } from './fixtures/autonomous/repo.mjs'

const session = (cwd, ...args) => accept(cli(cwd, 'milestone.mjs', ...args))
const integrate = (cwd, id, owner, script = '') =>
  cli(cwd, 'integration-candidate.mjs', 'integrate', id, owner, '--', process.execPath, '-e', script)

function accept(result) {
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

function refuse(result, message) {
  assert.equal(result.status, 1)
  assert.match(result.stderr, message)
}

function complete(cwd, id, path = id + '.txt') {
  const design = id + '-design.md'
  writeFileSync(join(cwd, design), '# Approved design\n')
  session(cwd, 'approve', id, design, 'build')
  const { owner } = session(cwd, 'claim', id)
  const { activePlan } = session(cwd, 'plan-start', id, owner, 'build')
  const worktree = activePlan.worktree
  const outcome = 'docs/superpowers/plans/' + id + '.md'
  mkdirSync(join(worktree, 'docs/superpowers/plans'), { recursive: true })
  writeFileSync(join(worktree, outcome), '# Build\n\n## Outcome\n\nChecks passed.\n')
  writeFileSync(join(worktree, path), id + '\n')
  git(worktree, 'add', '.')
  git(worktree, 'commit', '-m', 'Build ' + id)
  const reviewed = git(worktree, 'rev-parse', 'HEAD')
  return {
    ...session(cwd, 'plan-finish', id, owner, 'build', reviewed, outcome, 'pass'),
    owner
  }
}

test('rejects incomplete and legacy work', t => {
  const { cwd } = makeRepo(t)
  session(cwd, 'approve', 'first', 'design.md', 'build')
  const { owner } = session(cwd, 'claim', 'first')
  refuse(integrate(cwd, 'first', owner), /completed milestone/)
  const legacy = makeRepo(t, { autonomous: false })
  refuse(integrate(legacy.cwd, 'first', owner), /approval|autonomous-v1/)
})

test('interleaved milestones integrate in sequence and preserve dirty or unrelated worktrees', t => {
  const { cwd, root, origin } = makeRepo(t)
  const first = complete(cwd, 'first')
  const second = complete(cwd, 'second')
  assert.equal(first.integrationBase, second.integrationBase)
  const unrelated = join(root, 'unrelated')
  git(cwd, 'worktree', 'add', '--detach', unrelated, 'HEAD')
  git(cwd, 'config', 'core.excludesFile', join(root, 'excludes'))
  writeFileSync(join(root, 'excludes'), 'ignored.txt\n')
  writeFileSync(join(first.plans[0].worktree, 'ignored.txt'), 'Keep me')
  const a = accept(integrate(cwd, 'first', first.owner))
  const b = accept(integrate(cwd, 'second', second.owner))
  assert.equal(git(origin, 'rev-parse', 'dev'), b.candidate)
  assert.equal(git(origin, 'rev-list', '--parents', '-1', b.candidate),
    [b.candidate, a.candidate, second.completedTip].join(' '))
  assert.equal(git(origin, 'show', 'dev:first.txt'), 'first')
  assert.equal(git(origin, 'show', 'dev:second.txt'), 'second')
  assert.equal(git(origin, 'rev-parse', 'main'), first.integrationBase)
  assert.equal(readFileSync(join(first.plans[0].worktree, 'ignored.txt'), 'utf8'), 'Keep me')
  assert.ok(existsSync(unrelated))
  assert.ok(!existsSync(first.worktree))
  assert.ok(!existsSync(second.plans[0].worktree))
  assert.equal(git(cwd, 'rev-parse', first.branch), first.completedTip)
  assert.equal(git(cwd, 'rev-parse', second.plans[0].branch), second.plans[0].reviewedSha)
  assert.equal(accept(integrate(cwd, 'first', first.owner, 'process.exit(1)')).candidate, a.candidate)
})

test('retakes checks against the merged candidate when another writer advances dev', t => {
  const { cwd, root, origin } = makeRepo(t)
  const milestone = complete(cwd, 'first')
  const competitor = join(root, 'competitor')
  git(cwd, 'worktree', 'add', '-b', 'competing', competitor, 'origin/dev')
  writeFileSync(join(competitor, 'concurrent'), 'New tip\n')
  git(competitor, 'add', '.')
  git(competitor, 'commit', '-m', 'Concurrent update')
  const log = join(root, 'tested')
  const result = accept(integrate(cwd, 'first', milestone.owner, `
    const { execFileSync } = require('node:child_process')
    const { appendFileSync, existsSync } = require('node:fs')
    const log = ${JSON.stringify(log)}
    const first = !existsSync(log)
    appendFileSync(log, execFileSync('git', ['rev-parse', 'HEAD']))
    if (first) execFileSync('git', ['push', 'origin', 'HEAD:refs/heads/dev'], {
      cwd: ${JSON.stringify(competitor)}
    })
  `))
  const tested = readFileSync(log, 'utf8').trim().split('\n')
  assert.equal(tested.length, 2)
  assert.notEqual(tested[0], tested[1])
  assert.equal(tested[1], result.candidate)
  assert.equal(git(origin, 'show', 'dev:concurrent'), 'New tip')
})

test('leaves conflicting work isolated and refuses failed or dirty checks', t => {
  const { cwd, origin } = makeRepo(t)
  const first = complete(cwd, 'first', 'conflict.txt')
  const second = complete(cwd, 'second', 'conflict.txt')
  refuse(integrate(cwd, 'first', first.owner, 'process.exit(17)'), /checks failed/)
  refuse(integrate(cwd, 'first', first.owner,
    'require("node:fs").writeFileSync("dirty", "unreviewed")'), /dirty/)
  assert.equal(git(origin, 'rev-parse', 'dev'), first.integrationBase)
  const head = accept(integrate(cwd, 'second', second.owner)).candidate
  refuse(integrate(cwd, 'first', first.owner), /conflict/i)
  assert.equal(git(origin, 'rev-parse', 'dev'), head)
  assert.equal(git(first.worktree, 'rev-parse', 'HEAD'), first.completedTip)
  assert.equal(git(first.worktree, 'status', '--porcelain'), '')
})

test('verifies a recorded push after interruption before running checks again', t => {
  const { cwd, origin, root } = makeRepo(t)
  const milestone = complete(cwd, 'first')
  writeFileSync(join(origin, 'hooks', 'post-receive'), `#!${process.execPath}
const { execFileSync } = require('node:child_process')
execFileSync('git', ['config', '--file', ${JSON.stringify(join(cwd, '.git', 'config'))},
  'remote.origin.url', ${JSON.stringify(join(root, 'missing'))}])
`, { mode: 0o755 })
  refuse(integrate(cwd, 'first', milestone.owner), /fetch failed/)
  const pushed = git(origin, 'rev-parse', 'dev')
  assert.notEqual(pushed, milestone.integrationBase)
  assert.ok(existsSync(milestone.worktree))
  git(cwd, 'remote', 'set-url', 'origin', origin)
  assert.equal(accept(integrate(cwd, 'first', milestone.owner, 'process.exit(1)')).candidate, pushed)
  assert.ok(!existsSync(milestone.worktree))
})
