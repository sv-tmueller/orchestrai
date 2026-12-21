import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { cli, git, makeRepo } from './fixtures/autonomous/repo.mjs'

const run = (cwd, ...args) => cli(cwd, 'release-preview.mjs', ...args)
function result(cwd, ...args) {
  const output = run(cwd, ...args)
  assert.equal(output.status, 0, output.stderr)
  return JSON.parse(output.stdout)
}

function writeCommit(cwd, file, subject) {
  writeFileSync(join(cwd, file), subject + '\n')
  git(cwd, 'add', file)
  git(cwd, 'commit', '-m', subject)
  return git(cwd, 'rev-parse', 'HEAD')
}

function release(t) {
  const { cwd, origin } = makeRepo(t)
  git(cwd, 'switch', 'dev')
  const other = writeCommit(cwd, 'fix.txt', 'Standalone fix')
  mkdirSync(join(cwd, 'docs/milestones'), { recursive: true })
  for (const id of ['first', 'second']) {
    git(cwd, 'switch', '-c', 'milestone/' + id)
    writeCommit(cwd, 'docs/milestones/' + id + '.md', 'Record ' + id)
    writeCommit(cwd, id + '.txt', 'Finish ' + id)
    git(cwd, 'switch', 'dev')
    git(cwd, 'merge', '--no-ff', '-m', 'Integrate ' + id, 'milestone/' + id)
  }
  git(cwd, 'push', 'origin', 'dev')
  return { cwd, origin, other }
}

function decision(cwd, preview, disposition = 'approve', overrides = {}) {
  const name = 'decision.json'
  const { repository, base, head } = preview
  writeFileSync(join(cwd, name), JSON.stringify({ decision: disposition, repository, base, head, ...overrides }))
  return name
}

test('previews the complete remote range and active local milestone exclusions', t => {
  const { cwd, origin, other } = release(t)
  const running = join(cwd, '.git/orchestrai/milestones/running')
  mkdirSync(running, { recursive: true })
  writeFileSync(join(running, 'state.json'), JSON.stringify({ id: 'running', origin, step: 'working-plan' }))
  const preview = result(cwd, 'preview')
  assert.equal(preview.repository, origin)
  assert.equal(preview.base, git(cwd, 'rev-parse', 'origin/main'))
  assert.equal(preview.head, git(cwd, 'rev-parse', 'origin/dev'))
  assert.deepEqual(preview.milestones.map(row => row.path), ['docs/milestones/first.md', 'docs/milestones/second.md'])
  assert.deepEqual(preview.otherCommits.map(row => row.sha), [other])
  assert.deepEqual(new Set(preview.commits.map(row => row.sha)),
    new Set(git(cwd, 'rev-list', 'origin/main..origin/dev').split('\n')))
  assert.deepEqual(preview.excluded, ['running'])
  assert.deepEqual(result(cwd, 'handoff', decision(cwd, preview, 'decline')), { status: 'declined' })
  assert.match(run(cwd, 'handoff', decision(cwd, preview, 'approve', { repository: 'different' })).stderr,
    /repository or tips changed/)
  assert.equal(result(cwd, 'handoff', decision(cwd, preview)).status, 'approved')
})

for (const branch of ['main', 'dev']) {
  test('expires approval when ' + branch + ' changes', t => {
    const { cwd } = release(t)
    const preview = result(cwd, 'preview')
    const grant = decision(cwd, preview)
    git(cwd, 'switch', branch)
    writeCommit(cwd, branch + '.txt', 'Update ' + branch)
    git(cwd, 'push', 'origin', branch)
    const handoff = run(cwd, 'handoff', grant)
    assert.equal(handoff.status, 1)
    assert.match(handoff.stderr, /repository or tips changed/)
  })
}

test('verifies both approved parents on the first-parent main history', t => {
  const { cwd } = release(t)
  const preview = result(cwd, 'preview')
  const grant = decision(cwd, preview)
  git(cwd, 'switch', 'main')
  git(cwd, 'merge', '--no-ff', '-m', 'Release milestones', preview.head)
  const merge = git(cwd, 'rev-parse', 'HEAD')
  writeCommit(cwd, 'after.txt', 'Later main work')
  git(cwd, 'push', 'origin', 'main')
  assert.equal(result(cwd, 'verify', grant).merge, merge)
})

test('rejects a matching merge when alternate history is on the first-parent chain', t => {
  const { cwd } = release(t)
  const preview = result(cwd, 'preview')
  const grant = decision(cwd, preview)
  git(cwd, 'switch', '-c', 'alternate', preview.base)
  git(cwd, 'merge', '--no-ff', '-m', 'Release elsewhere', preview.head)
  git(cwd, 'switch', 'main')
  writeCommit(cwd, 'different.txt', 'Advance main')
  git(cwd, 'merge', '--no-ff', '-m', 'Merge alternate history', 'alternate')
  git(cwd, 'push', 'origin', 'main')
  const verify = run(cwd, 'verify', grant)
  assert.equal(verify.status, 1)
  assert.match(verify.stderr, /approved parents/)
})

test('holds legacy repositories', t => {
  const { cwd } = makeRepo(t, { autonomous: false })
  const preview = run(cwd, 'preview')
  assert.equal(preview.status, 1)
  assert.match(preview.stderr, /autonomous-v1 workflow is required/)
})

test('a verified push interrupted before local completion is included only once', t => {
  const { cwd, origin } = release(t)
  const dir = join(cwd, '.git/orchestrai/milestones/second')
  mkdirSync(dir, { recursive: true })
  const sha = git(cwd, 'rev-parse', 'origin/dev')
  const source = git(cwd, 'rev-parse', sha + '^2')
  writeFileSync(join(dir, 'state.json'), JSON.stringify({
    id: 'second', origin, step: 'complete', completedTip: source,
    integrationCandidates: [{ sha, source, checks: { status: 'pass' } }]
  }))
  const preview = result(cwd, 'preview')
  assert.ok(preview.milestones.some(row => row.path === 'docs/milestones/second.md'))
  assert.deepEqual(preview.excluded, [])
})
