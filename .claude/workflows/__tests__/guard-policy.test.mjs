import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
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

const repository = { ...info, html_url: 'https://github.com/Octo/Game', default_branch: 'main',
  private: false, allow_auto_merge: false, allow_squash_merge: false }
const protection = { required_status_checks: null, required_pull_request_reviews: {
  required_approving_review_count: 0, require_code_owner_reviews: false, require_last_push_approval: false },
  allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false }, enforce_admins: { enabled: true } }
const expectedRepo = { id: 42, name: 'octo/game' }
function runner(overrides = {}) {
  const answers = { 'repos/octo/game': repository, user: { login: 'Octo' },
    'repos/Octo/Game/branches/main/protection': protection, pr: [],
    'repos/Octo/Game/git/trees/main?recursive=1': { tree: [], truncated: false },
    'repos/Octo/Game/labels?per_page=100': [[]], ...overrides }
  return args => {
    const key = args[0] === 'pr' ? 'pr' : args.at(-1)
    if (!Object.hasOwn(answers, key)) throw new Error('unexpected read ' + key)
    return { code: answers[key] === null ? 1 : 0, stdout: JSON.stringify(answers[key]), stderr: 'read denied' }
  }
}

const write = { tool: 'Edit', input: { file_path: 'game.js' }, mode: 'manual' }
test('only the policy profile determines enforced writes', t => {
  const root = mkdtempSync(join(tmpdir(), 'policy-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const state = join(root, 'orchestrai')
  mkdirSync(join(state, 'sessions'), { recursive: true })
  const previous = process.env.XDG_STATE_HOME
  process.env.XDG_STATE_HOME = root
  t.after(() => { if (previous === undefined) delete process.env.XDG_STATE_HOME; else process.env.XDG_STATE_HOME = previous })
  writeFileSync(join(state, 'local-repos.json'), JSON.stringify({ repos: [entry.name] }))
  writeFileSync(join(state, 'organization-repos.json'), JSON.stringify({ repos: [entry.name] }))
  writeFileSync(join(state, 'sessions/fake.json'), JSON.stringify({ [entry.name]: { repoClass: 'organization' } }))
  const options = { expectedRepo, profile: 'local', repoClass: 'organization', sessionId: 'fake', stateDir: state }
  const session = policy.openGuardSession({ ...options, run: runner(), policyText })
  const decide = () => session.decide(write, { repoClass: 'organization', enforceList: [] })
  const answer = decide()
  assert.equal(answer.enforced, true)
  assert.equal(answer.decision, 'allow')
  assert.equal(session.profile, 'local')
  assert.match(session.compareMark(false), /missing machine mark/i)
  assert.deepEqual(decide(), answer)
  assert.equal(session.compareMark(true), null)
  assert.deepEqual(decide(), answer)
  const unenrolled = policy.openGuardSession({ ...options, run: runner(), policyText: '{"repos":[]}' })
  assert.equal(unenrolled.compareMark(true), null)
  assert.equal(unenrolled.compareMark(false), null)
  assert.equal(unenrolled.decide(write).enforced, false)
  for (const bad of [null, {}, { ...protection, required_status_checks: undefined },
    { ...protection, allow_deletions: {} }, { ...protection, required_pull_request_reviews: {} }]) {
    assert.throws(() => policy.openGuardSession({ ...options, policyText,
      run: runner({ 'repos/Octo/Game/branches/main/protection': bad }) }))
  }
  assert.throws(() => policy.openGuardSession({ ...options, policyText, run: runner({ 'repos/octo/game': null }) }))
})

test('startup checks the trusted target, GitHub origin, owner and default branch', () => {
  for (const change of [{ id: 7 }, { full_name: 'Octo/other' }, { html_url: 'https://example.com/Octo/Game' },
    { default_branch: '' }, { default_branch: '..' }]) {
    assert.throws(() => policy.openGuardSession({ policyText: '{"repos":[]}', expectedRepo,
      run: runner({ 'repos/octo/game': { ...repository, ...change } }) }))
  }
  assert.throws(() => policy.openGuardSession({ expectedRepo, run: runner() }))
  assert.throws(() => policy.openGuardSession({ expectedRepo, policyText, run: runner({ user: { login: 'other' } }) }))
  const org = { ...repository, owner: { login: 'Octo', type: 'Organization' } }
  const session = policy.openGuardSession({ expectedRepo, policyText: '{"repos":[]}', run: runner({ 'repos/octo/game': org }) })
  assert.equal(session.decide(write).enforced, false)
  assert.equal(session.decide(write).rule, 'organization')
})

test('obsolete full entries stop startup before any remote reads', () => {
  const old = { id: 43, name: 'octo/other', profile: 'full' }
  const guidance = /full.*obsolete.*identity.*name.*owner.*id.*local/i
  for (const repos of [[old], [entry, old], [old, entry]]) {
    const text = JSON.stringify({ repos })
    let calls = 0
    const run = args => { calls++; return runner()(args) }
    assert.throws(() => policy.parsePolicy(text), guidance)
    assert.throws(() => policy.openGuardSession({ policyText: text, expectedRepo, run }), guidance)
    assert.equal(calls, 0)
  }
})

test('incomplete supporting reads cannot open a local session', () => {
  const open = changes => policy.openGuardSession({ policyText, expectedRepo, run: runner(changes) })
  assert.equal(open({}).decide(write).decision, 'allow')
  for (const changes of [{ pr: [{}] }, { 'repos/Octo/Game/git/trees/main?recursive=1': {} },
    { 'repos/Octo/Game/git/trees/main?recursive=1': { tree: [], truncated: true } },
    { 'repos/Octo/Game/labels?per_page=100': [] },
    { 'repos/Octo/Game/branches/main/protection': { ...protection, required_pull_request_reviews: {
      required_approving_review_count: 0 } } }]) assert.throws(() => open(changes))
})

test('duplicate JSON fields cannot erase enrollment or replace the profile', () => {
  assert.throws(() => policy.parsePolicy(`{"repos":[${JSON.stringify(entry)}],"repos":[]}`))
  assert.throws(() => policy.parsePolicy('{"repos":[{"id":42,"name":"octo/game","profile":"full","profile":"local"}]}'))
})

test('incomplete PR and tree evidence cannot open an enrolled session', () => {
  const pr = { number: 1, isDraft: false, state: 'OPEN', headRefName: 'work', statusCheckRollup: [] }
  for (const changes of [{ pr: [{ ...pr, headRefName: 1 }] },
    { pr: [{ ...pr, statusCheckRollup: [{ name: 'tests', status: '' }] }] },
    { pr: [{ ...pr, statusCheckRollup: [{ context: 'tests', state: '' }] }] },
    { pr: [{ ...pr, statusCheckRollup: [{ name: 'tests', status: 'COMPLETED', conclusion: '' }] }] },
    { 'repos/Octo/Game/git/trees/main?recursive=1': { tree: [{ type: 'blob', path: '' }], truncated: false } }]) {
    assert.throws(() => policy.openGuardSession({ policyText, expectedRepo, run: runner(changes) }))
  }
})
