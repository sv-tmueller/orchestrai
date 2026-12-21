import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveIntegration, resolveWorkflow } from '../../tools/integration-branch.mjs'
import { agents, declaration, head, rejectedEvidence, sha } from './fixtures/integration-branch/evidence.mjs'

const cli = fileURLToPath(new URL('../../tools/integration-branch.mjs', import.meta.url))
const workflowCli = fileURLToPath(new URL('../../tools/workflow-mode.mjs', import.meta.url))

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

const workflowSetting = '- OrchestrAI workflow: autonomous-v1\n'

for (const branch of ['next', 'dev']) {
  test(`workflow defaults to legacy for ${branch}`, () => {
    assert.deepEqual(resolveWorkflow([head(branch)], () => agents(declaration(branch))),
      { branch, sha, workflow: 'legacy' })
  })

  test(`workflow selects autonomous-v1 for ${branch} from one pinned read`, () => {
    const reads = []
    const read = id => {
      reads.push(id)
      return agents(declaration(branch) + workflowSetting)
    }
    assert.deepEqual(resolveWorkflow([head(branch)], read), { branch, sha, workflow: 'autonomous-v1' })
    assert.deepEqual(reads, [sha])
    assert.deepEqual(resolveIntegration([head(branch)], read), { branch, sha })
  })
}

test('workflow recognizes the declaration with CRLF line endings', () => {
  const read = () => agents((declaration('dev') + workflowSetting).replaceAll('\n', '\r\n'))
  assert.deepEqual(resolveWorkflow([head('dev')], read), { branch: 'dev', sha, workflow: 'autonomous-v1' })
})

test('workflow ignores fenced examples and unrelated sections', () => {
  const examples = '~~~~md\n~~~\n' + workflowSetting + '~~~~\n## Examples\n' + workflowSetting
  const read = () => agents(declaration('dev') + examples)
  assert.deepEqual(resolveWorkflow([head('dev')], read), { branch: 'dev', sha, workflow: 'legacy' })
})

for (const [label, value] of [
  ['duplicate', workflowSetting + workflowSetting],
  ['empty', '- OrchestrAI workflow:\n'],
  ['unsupported', '- OrchestrAI workflow: autonomous-v2\n']
]) {
  test(`workflow rejects a ${label} setting while integration discovery still resolves`, () => {
    const read = () => agents(declaration('dev') + value)
    assert.throws(() => resolveWorkflow([head('dev')], read), /OrchestrAI workflow/)
    assert.deepEqual(resolveIntegration([head('dev')], read), { branch: 'dev', sha })
  })
}

for (const [label, heads, entry] of rejectedEvidence) {
  test(`rejects ${label}`, () => {
    assert.throws(() => resolveIntegration(heads, () => entry))
    assert.throws(() => resolveWorkflow(heads, () => entry))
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

  return { git, gitAt, local, mainSha, origin, remote, root, seed, integrationSha, upstream }
}

function runResolver({ git, local }, entryPoint = cli) {
  const snapshot = () => [
    git('rev-parse', 'HEAD'),
    git('symbolic-ref', 'HEAD'),
    git('status', '--porcelain=v1', '--untracked-files=all'),
    git('show-ref')
  ]
  const before = snapshot()
  const result = spawnSync(process.execPath, [entryPoint], { cwd: local, encoding: 'utf8' })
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

for (const branch of ['next', 'dev']) {
  for (const [workflow, remoteSetting, localSetting] of [
    ['legacy', '', workflowSetting],
    ['autonomous-v1', workflowSetting, '']
  ]) {
    test(`workflow CLI reports pinned ${workflow} on ${branch} despite opposite checkout settings`, t => {
      const repo = fixture(t, branch)
      writeFileSync(join(repo.seed, 'AGENTS.md'), declaration(branch) + remoteSetting)
      repo.upstream('commit', '-am', 'set workflow mode', '--allow-empty')
      const tip = {
        branch,
        sha: repo.upstream('rev-parse', 'HEAD'),
        mainSha: repo.mainSha
      }
      repo.upstream('push', 'origin', branch)
      repo.git('fetch', 'origin')
      writeFileSync(join(repo.local, 'AGENTS.md'), declaration(branch) + localSetting)

      const result = runResolver(repo, workflowCli)
      assert.equal(result.status, 0, result.stderr)
      assert.equal(result.stderr, '')
      assert.deepEqual(JSON.parse(result.stdout), { ...tip, workflow })

      const integration = runResolver(repo)
      assert.equal(integration.status, 0, integration.stderr)
      assert.deepEqual(JSON.parse(integration.stdout), tip)
    })
  }
}

for (const [label, change, error] of [
  ['a stale tracking ref', ({ upstream }) => {
    upstream('commit', '--allow-empty', '-m', 'advance the integration head')
    upstream('push', 'origin', 'next')
  }, /differs from the remote head/],
  ['duplicate workflow settings', ({ git, seed, upstream }) => {
    writeFileSync(join(seed, 'AGENTS.md'), declaration('next') + workflowSetting + workflowSetting)
    upstream('commit', '-am', 'declare workflow twice')
    upstream('push', 'origin', 'next')
    git('fetch', 'origin')
  }, /OrchestrAI workflow/],
  ['competing heads', ({ upstream }) => {
    upstream('push', 'origin', 'HEAD:refs/heads/dev')
  }, /exactly one remote integration head/]
]) {
  test(`workflow CLI refuses ${label} without changing checkout state`, t => {
    const repo = fixture(t, 'next')
    change(repo)
    const result = runResolver(repo, workflowCli)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, error)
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

// These tests run the documented Git commands locally. Host decision gates
// are covered by the advisor text tests and require a separate host trial.
const advisorCommands = [...readFileSync(new URL('../../skills/tm-advisor/SKILL.md', import.meta.url), 'utf8')
  .matchAll(/`(git (?:fetch|switch|merge) [^`]+)`/g)]
  .map(match => match[1].replace(/\s+/g, ' '))

function advisorGit(repo, kind, values = {}, options = {}) {
  const commands = {
    fetch: /^git fetch --no-tags /,
    track: /^git switch --no-overwrite-ignore --track -c /,
    switch: /^git switch --no-overwrite-ignore <branch>$/,
    merge: /^git merge --ff-only --no-overwrite-ignore <sha>$/
  }
  const command = advisorCommands.find(text => commands[kind].test(text))
  assert.ok(command, 'missing advisor command for ' + kind)
  const args = command.replace(/<(branch|sha)>/g, (_, key) => values[key])
    .split(' ').slice(1).map(arg => arg.replace(/^'|'$/g, ''))
  if (options.collision) {
    const result = spawnSync('git', args, { cwd: repo.local, encoding: 'utf8' })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /overwritten/i)
    assert.equal(readFileSync(join(repo.local, 'ignored.txt'), 'utf8'), 'keep my ignored bytes\n')
    return
  }
  repo.git(...args)
}

function verifiedTip(repo, branch) {
  advisorGit(repo, 'fetch')
  const result = runResolver(repo)
  assert.equal(result.status, 0, result.stderr)
  const observed = JSON.parse(result.stdout)
  assert.equal(observed.branch, branch)
  assert.equal(observed.mainSha, repo.mainSha)
  return observed
}

function assertCheckout(repo, branch, expectedTip) {
  assert.equal(repo.git('symbolic-ref', '--short', 'HEAD'), branch)
  assert.equal(repo.git('rev-parse', 'HEAD'), expectedTip)
  assert.equal(repo.git('rev-parse', 'refs/heads/main'), repo.mainSha)
}

function addIgnoredPathUpstream(repo, branch) {
  writeFileSync(join(repo.seed, 'ignored.txt'), 'tracked upstream bytes\n')
  repo.upstream('add', '-f', 'ignored.txt')
  repo.upstream('commit', '-m', 'track the previously ignored path')
  repo.upstream('push', 'origin', branch)
}

for (const branch of ['next', 'dev']) {
  test(`advisor Git commands create tracking ${branch} from clean main`, t => {
    const repo = fixture(t, branch)
    const observed = verifiedTip(repo, branch)
    advisorGit(repo, 'track', observed)
    assertCheckout(repo, branch, observed.sha)
    assert.equal(repo.git('rev-parse', '--symbolic-full-name', '@{upstream}'), 'refs/remotes/origin/' + branch)
  })

  test(`advisor Git commands reach an equal ${branch} from clean main`, t => {
    const repo = fixture(t, branch)
    repo.git('branch', '--track', branch, 'origin/' + branch)
    const observed = verifiedTip(repo, branch)
    advisorGit(repo, 'switch', observed)
    assertCheckout(repo, branch, observed.sha)
  })

  for (const start of ['main', branch]) {
    test(`advisor Git commands fast-forward behind ${branch} from ${start}`, t => {
      const repo = fixture(t, branch)
      repo.git('branch', '--track', branch, 'origin/' + branch)
      if (start === branch) repo.git('switch', branch)
      repo.upstream('commit', '--allow-empty', '-m', 'advance the integration head')
      repo.upstream('push', 'origin', branch)
      const observed = verifiedTip(repo, branch)
      assert.notEqual(observed.sha, repo.integrationSha)
      repo.git('merge-base', '--is-ancestor', repo.integrationSha, observed.sha)
      if (start === 'main') advisorGit(repo, 'switch', observed)
      advisorGit(repo, 'merge', observed)
      assertCheckout(repo, branch, observed.sha)
    })
  }

  test(`advisor tracking switch preserves an ignored file on main for ${branch}`, t => {
    const repo = fixture(t, branch)
    addIgnoredPathUpstream(repo, branch)
    writeFileSync(join(repo.local, 'ignored.txt'), 'keep my ignored bytes\n')
    const observed = verifiedTip(repo, branch)
    advisorGit(repo, 'track', observed, { collision: true })
    assertCheckout(repo, 'main', repo.mainSha)
    assert.equal(repo.git('branch', '--list', branch), '')
  })

  test(`advisor fast-forward preserves an ignored file after switching to ${branch}`, t => {
    const repo = fixture(t, branch)
    repo.git('branch', '--track', branch, 'origin/' + branch)
    addIgnoredPathUpstream(repo, branch)
    writeFileSync(join(repo.local, 'ignored.txt'), 'keep my ignored bytes\n')
    const observed = verifiedTip(repo, branch)
    advisorGit(repo, 'switch', observed)
    advisorGit(repo, 'merge', observed, { collision: true })
    assertCheckout(repo, branch, repo.integrationSha)
  })
}

test('release evidence survives deletion of a remote plan ref and later integration work', t => {
  const repo = fixture(t, 'next')
  const milestonePath = 'docs/milestone.md'
  const planPath = 'docs/final-plan.md'
  const milestone = '# Milestone: Example release\n\n## Plans\n\n1. Final plan (running). [Plan](final-plan.md).\n'
  repo.upstream('switch', '-c', 'plan/final')
  mkdirSync(join(repo.seed, 'docs'))
  writeFileSync(join(repo.seed, milestonePath), milestone)
  writeFileSync(join(repo.seed, planPath), '# Final plan\n')
  repo.upstream('add', 'docs')
  repo.upstream('commit', '-m', 'start milestone')
  writeFileSync(join(repo.seed, planPath), '# Final plan\n\n## Outcome\n\nKept after trial.\n')
  repo.upstream('commit', '-am', 'record plan outcome')
  const outcome = repo.upstream('rev-parse', 'HEAD')
  repo.upstream('push', 'origin', 'plan/final')
  repo.upstream('switch', 'next')
  repo.upstream('merge', '--ff-only', 'plan/final')
  repo.upstream('commit', '--allow-empty', '-m', 'finish milestone checks')
  const releasedTip = repo.upstream('rev-parse', 'HEAD')
  repo.upstream('switch', 'main')
  repo.upstream('merge', '--no-ff', 'next', '-m', 'release the milestone')
  const releaseMerge = repo.upstream('rev-parse', 'HEAD')
  repo.upstream('push', 'origin', 'main')
  repo.upstream('switch', 'next')
  writeFileSync(join(repo.seed, 'docs/later.md'), 'Later work.\n')
  repo.upstream('add', 'docs/later.md')
  repo.upstream('commit', '-m', 'add unrelated backlog item')
  repo.upstream('push', 'origin', 'next')
  repo.remote('update-ref', '-d', 'refs/heads/plan/final')

  const fresh = join(repo.root, 'fresh')
  repo.gitAt(repo.root, 'clone', repo.origin, fresh)
  const git = (...args) => repo.gitAt(fresh, ...args)
  const ancestor = (older, newer) => {
    const result = spawnSync('git', ['merge-base', '--is-ancestor', older, newer], { cwd: fresh })
    assert.ok(result.status === 0 || result.status === 1)
    return result.status === 0
  }
  assert.equal(git('branch', '-r', '--list', 'origin/plan/*'), '')
  assert.notEqual(git('rev-parse', 'origin/next'), releasedTip)
  const qualifying = git('rev-list', '--first-parent', '--parents', 'origin/main').split('\n')
    .map(line => line.split(' '))
    .filter(([, first, second, extra]) => {
      if (!first || !second || extra) return false
      if (git('show', second + ':' + milestonePath) !== milestone.trimEnd()) return false
      const recordedOutcome = git('log', '--format=%H', '-G', '^## Outcome$', second, '--', planPath)
      assert.equal(recordedOutcome, outcome)
      assert.match(git('show', recordedOutcome + ':' + planPath), /^## Outcome$/m)
      return !ancestor(recordedOutcome, first) && ancestor(recordedOutcome, second)
        && ancestor(second, 'origin/next')
    })
  assert.deepEqual(qualifying, [[releaseMerge, repo.mainSha, releasedTip]])
})
