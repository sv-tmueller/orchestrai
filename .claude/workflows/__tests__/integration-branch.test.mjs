import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveIntegration } from '../../tools/integration-branch.mjs'
import { agents, declaration, head, rejectedEvidence, sha } from './fixtures/integration-branch/evidence.mjs'

const cli = fileURLToPath(new URL('../../tools/integration-branch.mjs', import.meta.url))

for (const branch of ['next', 'dev']) {
  for (const [ending, mode] of [['\n', '100644'], ['\r\n', '100755']]) {
    test(`resolves ${branch} with ${JSON.stringify(ending)} and reads only the pinned SHA`, () => {
      const reads = []
      const read = id => {
        reads.push(id)
        const contents = '~~~md\n' + declaration('other') + '~~~\n' + declaration(branch)
          + 'The branch may change someday.\n````md\n```\n- Integration branch: other\n````\n'
          + '## Examples\n- Integration branch: other\n'
        return agents(contents.replaceAll('\n', ending), mode)
      }
      assert.deepEqual(resolveIntegration([head(branch)], read), { branch, sha })
      assert.deepEqual(reads, [sha])
    })
  }
}

for (const [label, heads, entry] of rejectedEvidence) {
  test(`rejects ${label}`, () => {
    assert.throws(() => resolveIntegration(heads, () => entry))
  })
}

test('fails closed when the pinned instructions cannot be read', () => {
  assert.throws(() => resolveIntegration([head('dev')], () => {
    throw new Error('read failed')
  }), /read failed/)
})

function fixture(t, branch) {
  const root = mkdtempSync(join(tmpdir(), 'integration-branch-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const origin = join(root, 'origin.git')
  const local = join(root, 'local')
  const seed = join(root, 'seed')
  const gitAt = (cwd, ...args) => execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trimEnd()
  const upstream = (...args) => gitAt(seed, ...args)
  const remote = (...args) => gitAt(origin, ...args)
  const git = (...args) => gitAt(local, ...args)

  gitAt(root, 'init', '--bare', '-b', 'main', origin)
  gitAt(root, 'clone', origin, seed)
  upstream('config', 'user.name', 'Integration Test')
  upstream('config', 'user.email', 'integration@example.invalid')
  writeFileSync(join(seed, '.gitignore'), 'ignored.txt\n')
  writeFileSync(join(seed, 'AGENTS.md'), 'Main instructions\n')
  upstream('add', '.')
  upstream('commit', '-m', 'main')
  const mainSha = upstream('rev-parse', 'HEAD')
  upstream('push', 'origin', 'main')
  upstream('switch', '-c', branch)
  writeFileSync(join(seed, 'AGENTS.md'), declaration(branch))
  upstream('commit', '-am', 'declare integration')
  const integrationSha = upstream('rev-parse', 'HEAD')
  upstream('push', 'origin', branch)
  gitAt(root, 'clone', origin, local)
  git('config', 'user.name', 'Integration Test')
  git('config', 'user.email', 'integration@example.invalid')

  return { git, local, mainSha, origin, remote, root, seed, integrationSha, upstream }
}

function runResolver({ git, local }) {
  const snapshot = () => [
    git('rev-parse', 'HEAD'),
    git('symbolic-ref', 'HEAD'),
    git('status', '--porcelain=v1', '--untracked-files=all'),
    git('show-ref')
  ]
  const before = snapshot()
  const result = spawnSync(process.execPath, [cli], { cwd: local, encoding: 'utf8' })
  assert.deepEqual(snapshot(), before)
  return result
}

for (const branch of ['next', 'dev']) {
  test(`CLI resolves ${branch} using pinned instructions and changes no checkout state`, t => {
    const repo = fixture(t, branch)
    writeFileSync(join(repo.local, 'AGENTS.md'), 'Dirty local instructions\n')
    const result = runResolver(repo)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stderr, '')
    assert.deepEqual(JSON.parse(result.stdout), { branch, sha: repo.integrationSha, mainSha: repo.mainSha })
  })
}

const invalidOrigins = [
  ['deleted remote next despite a cached ref', ({ git, remote }) => {
    remote('update-ref', '-d', 'refs/heads/next')
    assert.ok(git('rev-parse', 'refs/remotes/origin/next'))
  }],
  ['a candidate tip that moved after fetch', ({ upstream }) => {
    upstream('commit', '--allow-empty', '-m', 'move next')
    upstream('push', 'origin', 'next')
  }],
  ['missing main', ({ remote }) => remote('update-ref', '-d', 'refs/heads/main')],
  ['a listing failure', ({ git, root }) => git('remote', 'set-url', 'origin', join(root, 'absent.git'))],
  ['multiple fetch destinations', ({ git, root }) => git('config', '--add', 'remote.origin.url', join(root, 'elsewhere.git'))],
  ['multiple push destinations', ({ git, origin }) => {
    git('config', '--add', 'remote.origin.pushurl', origin)
    git('config', '--add', 'remote.origin.pushurl', origin)
  }],
  ['different fetch and push destinations', ({ git, root }) => git('remote', 'set-url', '--push', 'origin', join(root, 'elsewhere.git'))]
]

for (const [label, change] of invalidOrigins) {
  test(`CLI refuses ${label} without changing checkout state`, t => {
    const repo = fixture(t, 'next')
    change(repo)
    const result = runResolver(repo)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /^integration branch: .+/)
  })
}
