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
