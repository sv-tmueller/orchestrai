import test from 'node:test'
import assert from 'node:assert/strict'
import * as policy from '../../guard/policy.mjs'

const entry = { id: 42, name: 'octo/game', profile: 'local' }
const policyText = JSON.stringify({ repos: [entry] })
const info = { id: 42, full_name: 'Octo/Game', owner: { login: 'Octo', type: 'User' }, archived: false }

test('lookup binds the profile to both identifiers and the personal owner', () => {
  const lookup = policy.parsePolicy(policyText)
  assert.equal(lookup(info).profile, 'local')
  for (const change of [{ id: 43 }, { full_name: 'octo/moved' }, { archived: true },
    { owner: { login: 'Octo', type: 'Organization' } }, { owner: { login: 'Octo', type: 'Bot' } },
    { owner: { login: 'other', type: 'User' } }]) assert.throws(() => lookup({ ...info, ...change }))
  assert.equal(lookup({ ...info, id: 43, full_name: 'org/game', owner: { login: 'org', type: 'Organization' } }), null)
  assert.equal(policy.parsePolicy('{"repos":[]}')(info), null)
})

test('only a complete unambiguous policy opens', () => {
  for (const raw of [null, '', '{}', 'null', '{"repos":{},"all":true}', '{"repos":[],"all":true}']) {
    assert.throws(() => policy.parsePolicy(raw))
  }
  for (const entries of [[null], [entry, entry], [entry, { ...entry, id: 43, name: 'OCTO/game' }],
    ...[{ id: 0 }, { id: 1.1 }, { id: 2 ** 53 }, { profile: null }, { profile: 'auto' }, { name: '../game' },
      { name: 'octo/game/extra' }, { mode: 'off' }].map(change => [{ ...entry, ...change }])]) {
    assert.throws(() => policy.parsePolicy(JSON.stringify({ repos: entries })))
  }
})
