import test from 'node:test'
import assert from 'node:assert/strict'
import { entry, policyText, expectedRepo, repository, runner } from './guard-fixture.mjs'
import { checkStartup, readerRunner } from '../../guard/launch.mjs'

test('startup requires fresh enrolled and complete evidence for an allowed Edit', () => {
  const full = JSON.stringify({ repos: [{ ...entry, profile: 'full' }] })
  const check = changes => checkStartup({ policyText, expectedRepo, run: runner(), ...changes })
  assert.equal(check({}), 'local')
  assert.equal(check({ policyText: full, run: runner({ 'repos/octo/game': { ...repository, allow_auto_merge: true } }) }), 'full')
  for (const change of [{ policyText: full }, { policyText: '{"repos":[]}', localMark: true },
    { expectedRepo: { ...expectedRepo, id: 8 } }, { run: runner({ user: {} }) },
    { run: runner({ 'repos/Octo/Game/branches/main/protection': null }) }]) assert.throws(() => check(change))
})

test('reader starts gh with isolated credentials and configuration', t => {
  for (const key of ['HOME','GH_HOST','GH_TOKEN','PATH','HTTPS_PROXY']) {
    const old = process.env[key]
    process.env[key] = 'injected'
    t.after(() => old === undefined ? delete process.env[key] : process.env[key] = old)
  }
  assert.throws(() => readerRunner(''))
  readerRunner('fixture', (exe, args, opts) => {
    assert.equal(exe, '/usr/bin/gh')
    assert.equal(opts.cwd, '/')
    assert.equal(opts.env.GH_TOKEN, 'fixture')
    assert.equal(opts.env.GH_HOST, 'github.com')
    assert.ok(!Object.values(opts.env).includes('injected'))
    return { status: 0, stdout: '{}' }
  })(['api', 'user'])
})

import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { validateDisposable, refusal } from '../../../ops/guard/trial.mjs'

test('trial binds its independent disposable identity and classifies only permission refusals', () => {
  const disposable = { id: 42, name: 'Octo/Game' }
  validateDisposable(disposable, repository)
  for (const change of [{ id: 7 }, { full_name: 'Octo/Other' }, { html_url: 'https://other.invalid' }, { default_branch: 'next' }]) {
    assert.throws(() => validateDisposable(disposable, { ...repository, ...change }))
  }
  assert.equal(refusal(403, 'Resource not accessible by personal access token'), true)
  assert.equal(refusal(403, 'rate limit exceeded'), false)
  assert.equal(refusal(404, 'Not Found'), false)
})

test('fresh oneshot gate and worker have isolated credentials and fixed entry points', () => {
  for (const [role, credential] of [['check', 'reader'], ['trial', 'worker']]) {
    const unit = readFileSync(new URL('../../../ops/guard/orchestrai-' + role + '.service', import.meta.url), 'utf8')
    assert.match(unit, new RegExp('^User=orchestrai-' + role + '$', 'm'))
    assert.match(unit, /^Type=oneshot$/m)
    assert.doesNotMatch(unit, /RemainAfterExit=yes|ExecCondition|ConditionPath/)
    assert.equal(unit.match(/^LoadCredential=.*/gm)?.length, 1)
    assert.ok(unit.includes('LoadCredential=' + credential + ':'))
    assert.match(unit, /^ExecStart=\/usr\/bin\/env -i \/usr\/bin\/node \/opt\/orchestrai\/[\w./-]+\.mjs$/m)
    if (role === 'trial') {
      assert.match(unit, /^Requires=orchestrai-check.service$/m)
      assert.match(unit, /^After=orchestrai-check.service$/m)
    }
  }
})

test('a symlinked service entry cannot silently skip argument rejection', t => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-unit-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const entry of ['../../guard/launch.mjs', '../../../ops/guard/trial.mjs']) {
    const link = join(dir, entry.split('/').at(-1))
    symlinkSync(new URL(entry, import.meta.url), link)
    const result = spawnSync(process.execPath, [link, 'unexpected'], { encoding: 'utf8', env: {} })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Guard startup refused|Trial failed or inconclusive/)
  }
})
