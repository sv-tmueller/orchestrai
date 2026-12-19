/**
 * Tests for tm-repo-guard: the read-only check (issue #472, batch #470),
 * apply (issue #481), the statuses mode (issue #501) and the config dirs
 * part of Check (issue #502).
 *
 * `repo-guard.mjs` ships with the plugin at
 * `.claude/skills/tm-repo-guard/repo-guard.mjs`. It reads the GitHub state of
 * every repo the user owns and prints one state per repo: set up, not set up,
 * or blocked. These tests cover the pure rule functions, the read-only guard
 * on every gh call, and a full collect() run over a made-up fixture with a
 * fake runner. Apply is tested the same way, against a stateful fake that
 * answers every read and write; no test spawns gh or touches a real repo.
 * Repo and owner names are invented.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { basename, dirname } from 'node:path'

import {
  isReadOnly,
  guarded,
  selectRepos,
  prCheckNames,
  newestChecks,
  classifyProtection,
  countTestFiles,
  hasPipelineLabels,
  planChanges,
  evaluate,
  collect,
  render,
  buildWrites,
  confirmToken,
  isAllowedWrite,
  writeGuarded,
  writeArgs,
  runApply,
  findConfigDirs,
  collectConfigDirs,
  renderConfigDirs,
  main,
} from '../../skills/tm-repo-guard/repo-guard.mjs'

// ---------------------------------------------------------------------------
// Read-only guard
// ---------------------------------------------------------------------------
// Every read call Check makes. The write fence is tested against the same list.
const ACCEPTED_READS = [
  ['--version'],
  ['api', 'user'],
  ['api', '--paginate', '--slurp', 'user/repos?affiliation=owner&per_page=100'],
  ['api', 'repos/acme/widget'],
  ['api', 'repos/acme/widget/branches/main/protection'],
  ['api', 'repos/acme/widget/git/trees/main?recursive=1'],
  ['api', '--paginate', '--slurp', 'repos/acme/widget/labels?per_page=100'],
  ['pr', 'list', '--repo', 'acme/widget', '--state', 'all', '--limit', '10', '--json', 'number,isDraft,state,headRefName,statusCheckRollup'],
]

describe('isReadOnly', () => {
  for (const args of ACCEPTED_READS) {
    test(`accepts: gh ${args.join(' ')}`, () => {
      assert.equal(isReadOnly(args), true)
    })
  }

  const rejected = [
    ['api', '-X', 'POST', 'repos/acme/widget/labels'],
    ['api', '-XPUT', 'repos/acme/widget/topics'],
    ['api', '--method=PATCH', 'repos/acme/widget'],
    ['api', '--method', 'DELETE', 'repos/acme/widget'],
    // gh api switches to POST when given a field, with no -X at all.
    ['api', 'repos/acme/widget/labels', '-f', 'name=x'],
    ['api', 'repos/acme/widget/labels', '-F', 'name=x'],
    ['api', 'repos/acme/widget/labels', '--field', 'name=x'],
    ['api', 'repos/acme/widget/labels', '--raw-field', 'name=x'],
    ['api', 'repos/acme/widget/labels', '--input', 'body.json'],
    ['api', 'graphql'],
    ['api', 'graphql', '--paginate'],
    ['api'],
    ['api', 'user', 'repos/acme/widget'],
    ['pr', 'merge', '12'],
    ['pr', 'list', '--repo', 'acme/widget', '--web'],
    ['pr', 'list', '--repo', 'acme/widget', '--search', 'x'],
    ['repo', 'edit', 'acme/widget', '--enable-auto-merge'],
    ['label', 'create', 'x'],
    ['issue', 'list'],
    ['--version', 'extra'],
    ['version'],
    ['api', '--version'],
    [],
  ]
  for (const args of rejected) {
    test(`rejects: gh ${args.join(' ') || '(no args)'}`, () => {
      assert.equal(isReadOnly(args), false)
    })
  }
})

// ---------------------------------------------------------------------------
// gh version (issue #553)
// ---------------------------------------------------------------------------
// Check and Apply read the labels with `gh api --slurp`, which needs gh 2.48.
// On an older gh they now fail first with one line that names the version.
describe('gh version', () => {
  const ubuntu245 = 'gh version 2.45.0 (2025-07-18 Ubuntu 2.45.0-1ubuntu0.3)\nhttps://github.com/cli/cli/releases/tag/v2.45.0\n'
  const out = (stdout, code = 0) => ({ code, stdout, stderr: '' })

  // Answers --version with `version` and every other call with an error, and
  // records what it was asked.
  function runnerFor(version) {
    const calls = []
    const run = (args) => {
      calls.push(args)
      if (args.join(' ') === '--version') return version
      return { code: 1, stdout: '', stderr: 'gh: stop here' }
    }
    return { run, calls }
  }
  const keys = (calls) => calls.map((a) => a.join(' '))

  const tooOld = [
    ['2.45.0 from Ubuntu', ubuntu245, 'gh 2.45.0 found, gh 2.48 or newer needed'],
    ['2.47.9', out('gh version 2.47.9 (2024-04-10)\n'), 'gh 2.47.9 found, gh 2.48 or newer needed'],
    ['1.99.0', out('gh version 1.99.0 (2022-01-01)\n'), 'gh 1.99.0 found, gh 2.48 or newer needed'],
  ]
  for (const [name, answer, line] of tooOld) {
    const version = typeof answer === 'string' ? out(answer) : answer
    test(`${name}: Check throws one line and makes no other call`, () => {
      const { run, calls } = runnerFor(version)
      assert.throws(() => collect(run), (err) => err.message === line)
      assert.deepEqual(keys(calls), ['--version'])
    })
    test(`${name}: Apply exits 1 with the line and makes no other call`, () => {
      const { run, calls } = runnerFor(version)
      const { code, text } = runApply(run, ['widget'])
      assert.equal(code, 1)
      assert.equal(text, `could not read: ${line}\nnothing written\n`)
      assert.deepEqual(keys(calls), ['--version'])
    })
  }

  const newEnough = [
    ['2.48.0', 'gh version 2.48.0 (2024-04-24)\n'],
    ['2.103.3, where a float compare would refuse', 'gh version 2.103.3 (2026-10-26)\n'],
    ['3.0.0', 'gh version 3.0.0 (2027-01-01)\n'],
  ]
  for (const [name, stdout] of newEnough) {
    test(`${name}: Check goes on to api user`, () => {
      const { run, calls } = runnerFor(out(stdout))
      assert.throws(() => collect(run), /user/)
      assert.deepEqual(keys(calls), ['--version', 'api user'])
    })
    test(`${name}: Apply goes on to api user`, () => {
      const { run, calls } = runnerFor(out(stdout))
      runApply(run, ['widget'])
      assert.deepEqual(keys(calls), ['--version', 'api user'])
    })
  }

  const unreadable = [
    ['a non-zero exit', out('gh version 2.60.0 (2025-01-01)\n', 1)],
    ['empty output', out('')],
    ['a dev build', out('gh version DEV (unknown)\n')],
    ['text that is not a version line', out('something else\n')],
    ['a version line on the second line only', out('\ngh version 2.60.0 (2025-01-01)\n')],
  ]
  for (const [name, version] of unreadable) {
    const line = 'gh version unknown, gh 2.48 or newer needed'
    test(`${name}: Check fails closed with the unknown line`, () => {
      const { run, calls } = runnerFor(version)
      assert.throws(() => collect(run), (err) => err.message === line)
      assert.deepEqual(keys(calls), ['--version'])
    })
    test(`${name}: Apply fails closed with the unknown line`, () => {
      const { run, calls } = runnerFor(version)
      const { code, text } = runApply(run, ['widget'])
      assert.equal(code, 1)
      assert.equal(text, `could not read: ${line}\nnothing written\n`)
      assert.deepEqual(keys(calls), ['--version'])
    })
  }

  test('a usage error in Apply still exits 2 with no gh call', () => {
    const { run, calls } = runnerFor(out(ubuntu245))
    assert.equal(runApply(run, []).code, 2)
    assert.deepEqual(calls, [])
  })


})

// ---------------------------------------------------------------------------
// selectRepos
// ---------------------------------------------------------------------------
describe('selectRepos', () => {
  const repos = [
    { full_name: 'octo/mine', owner: { login: 'octo' }, archived: false },
    { full_name: 'octo/old', owner: { login: 'octo' }, archived: true },
    { full_name: 'some-org/shared', owner: { login: 'some-org' }, archived: false },
    { full_name: 'octo/forked', owner: { login: 'octo' }, archived: false, fork: true },
  ]

  test('keeps owned, unarchived repos only, forks included', () => {
    assert.deepEqual(
      selectRepos(repos, 'octo').map((r) => r.full_name),
      ['octo/mine', 'octo/forked']
    )
  })

  test('drops an organization repo even when the endpoint returned it', () => {
    assert.deepEqual(selectRepos(repos, 'some-org').map((r) => r.full_name), ['some-org/shared'])
    assert.deepEqual(selectRepos(repos, 'nobody'), [])
  })
})

// ---------------------------------------------------------------------------
// prCheckNames
// ---------------------------------------------------------------------------
describe('prCheckNames', () => {
  const run = (name, conclusion = 'SUCCESS') => ({ __typename: 'CheckRun', name, conclusion })
  const ctx = (context) => ({ __typename: 'StatusContext', context, state: 'SUCCESS' })

  test('takes check run names, deduplicated and sorted, across PRs', () => {
    const prs = [
      { statusCheckRollup: [run('Unit tests'), run('Version bump guard')] },
      { statusCheckRollup: [run('Unit tests')] },
    ]
    assert.deepEqual(prCheckNames(prs), ['Unit tests', 'Version bump guard'])
  })

  test('skips runs whose conclusion is SKIPPED', () => {
    const prs = [{ statusCheckRollup: [run('e2e', 'SKIPPED'), run('Unit tests')] }]
    assert.deepEqual(prCheckNames(prs), ['Unit tests'])
  })

  test('only SKIPPED runs means no checks', () => {
    assert.deepEqual(prCheckNames([{ statusCheckRollup: [run('e2e', 'SKIPPED')] }]), [])
  })

  test('takes status contexts but not the orchestrai/ agent verdicts', () => {
    const prs = [{ statusCheckRollup: [ctx('ci/legacy'), ctx('orchestrai/review'), ctx('orchestrai/test')] }]
    assert.deepEqual(prCheckNames(prs), ['ci/legacy'])
  })

  test('empty, missing and null rollups give no names', () => {
    assert.deepEqual(prCheckNames([]), [])
    assert.deepEqual(prCheckNames([{ statusCheckRollup: [] }, { statusCheckRollup: null }, {}]), [])
  })
})

// ---------------------------------------------------------------------------
// newestChecks
// ---------------------------------------------------------------------------
describe('newestChecks', () => {
  const done = (name, conclusion = 'SUCCESS') => ({ __typename: 'CheckRun', name, status: 'COMPLETED', conclusion })
  const running = (name) => ({ __typename: 'CheckRun', name, status: 'IN_PROGRESS', conclusion: '' })
  const ctx = (context, state = 'SUCCESS') => ({ __typename: 'StatusContext', context, state })
  const pr = (number, statusCheckRollup, isDraft = false) => ({ number, isDraft, statusCheckRollup })

  test('picks the highest number in any input order', () => {
    const prs = [pr(7, [done('old')]), pr(9, [done('new')]), pr(8, [done('mid')])]
    assert.deepEqual(newestChecks(prs), { pr: 9, names: ['new'] })
    assert.deepEqual(newestChecks([...prs].reverse()), { pr: 9, names: ['new'] })
  })

  test('skips a draft and uses the next older PR', () => {
    const prs = [pr(9, [done('fast')], true), pr(8, [done('Unit tests'), done('lint')])]
    assert.deepEqual(newestChecks(prs), { pr: 8, names: ['Unit tests', 'lint'] })
  })

  test('skips a PR with a check still running', () => {
    const prs = [pr(9, [done('Unit tests'), running('e2e')]), pr(8, [done('Unit tests')])]
    assert.deepEqual(newestChecks(prs), { pr: 8, names: ['Unit tests'] })
  })

  test('skips a PR with a status context that is still pending', () => {
    const prs = [pr(9, [ctx('ci/legacy', 'PENDING')]), pr(8, [ctx('ci/legacy', 'SUCCESS')])]
    assert.deepEqual(newestChecks(prs), { pr: 8, names: ['ci/legacy'] })
  })

  test('skips a PR with only skipped checks', () => {
    const prs = [pr(9, [done('e2e', 'SKIPPED')]), pr(8, [done('Unit tests')])]
    assert.deepEqual(newestChecks(prs), { pr: 8, names: ['Unit tests'] })
  })

  test('skips a PR with only orchestrai/ statuses, and never names them', () => {
    const prs = [pr(9, [ctx('orchestrai/review'), ctx('orchestrai/test')]), pr(8, [done('Unit tests'), ctx('orchestrai/review')])]
    assert.deepEqual(newestChecks(prs), { pr: 8, names: ['Unit tests'] })
  })

  test('skips an empty or null rollup', () => {
    const prs = [pr(9, []), pr(8, null), pr(7, undefined), pr(6, [done('Unit tests')])]
    assert.deepEqual(newestChecks(prs), { pr: 6, names: ['Unit tests'] })
  })

  test('no PRs, or none that qualify, gives no PR and no names', () => {
    assert.deepEqual(newestChecks([]), { pr: null, names: [] })
    assert.deepEqual(newestChecks([pr(3, [running('x')]), pr(2, [], true)]), { pr: null, names: [] })
  })

  test('a failed check still counts as having run', () => {
    const prs = [pr(5, [done('Unit tests', 'FAILURE'), ctx('ci/legacy', 'ERROR')])]
    assert.deepEqual(newestChecks(prs), { pr: 5, names: ['Unit tests', 'ci/legacy'] })
  })

  test('names are deduplicated and sorted', () => {
    const prs = [pr(5, [done('b'), done('a'), done('b')])]
    assert.deepEqual(newestChecks(prs).names, ['a', 'b'])
  })

  describe('the CI setup PR counts only once it is merged', () => {
    const setup = (number, state, rollup = [done('tests')]) => ({
      number,
      isDraft: false,
      state,
      headRefName: 'orchestrai/ci-setup',
      statusCheckRollup: rollup,
    })
    const older = pr(4, [done('Unit tests')])

    test('an open CI PR with finished red checks is skipped', () => {
      const prs = [setup(9, 'OPEN', [done('tests', 'FAILURE')]), older]
      assert.deepEqual(newestChecks(prs), { pr: 4, names: ['Unit tests'] })
    })

    test('an open CI PR with finished green checks is skipped too', () => {
      assert.deepEqual(newestChecks([setup(9, 'OPEN'), older]), { pr: 4, names: ['Unit tests'] })
    })

    test('a closed CI PR is skipped', () => {
      assert.deepEqual(newestChecks([setup(9, 'CLOSED'), older]), { pr: 4, names: ['Unit tests'] })
    })

    test('a merged CI PR counts when ci.yml is on the default branch', () => {
      assert.deepEqual(newestChecks([setup(9, 'MERGED'), older], true), { pr: 9, names: ['tests'] })
    })

    test('a merged CI PR is skipped when ci.yml is not on the default branch', () => {
      assert.deepEqual(newestChecks([setup(9, 'MERGED'), older], false), { pr: 4, names: ['Unit tests'] })
    })

    test('a merged CI PR is skipped when the flag is omitted', () => {
      assert.deepEqual(newestChecks([setup(9, 'MERGED'), older]), { pr: 4, names: ['Unit tests'] })
    })

    test('the flag does not let an open CI PR count', () => {
      assert.deepEqual(newestChecks([setup(9, 'OPEN'), older], true), { pr: 4, names: ['Unit tests'] })
    })

    test('the flag changes nothing for a PR from another branch', () => {
      const other = { ...setup(9, 'MERGED'), headRefName: 'feat/x' }
      assert.deepEqual(newestChecks([other, older], false), { pr: 9, names: ['tests'] })
    })

    test('a PR from another branch counts whatever its state', () => {
      const other = { ...setup(9, 'OPEN'), headRefName: 'feat/x' }
      assert.deepEqual(newestChecks([other, older]), { pr: 9, names: ['tests'] })
      const noHead = { ...setup(9, 'OPEN'), headRefName: undefined, state: undefined }
      assert.deepEqual(newestChecks([noHead, older]), { pr: 9, names: ['tests'] })
    })

    test('only the exact branch name is skipped', () => {
      const near = { ...setup(9, 'OPEN'), headRefName: 'orchestrai/ci-setup-2' }
      assert.deepEqual(newestChecks([near, older]), { pr: 9, names: ['tests'] })
    })
  })
})

// ---------------------------------------------------------------------------
// ciCheckState
// ---------------------------------------------------------------------------
describe('classifyProtection', () => {
  const CARRY_OFF = {
    required_linear_history: false,
    required_conversation_resolution: false,
    block_creations: false,
    lock_branch: false,
    allow_fork_syncing: false,
    dismiss_stale_reviews: false,
  }

  test('exit 0 is present, with the union of both required-check shapes', () => {
    const body = {
      required_status_checks: {
        strict: true,
        contexts: ['Unit tests', 'lint'],
        checks: [{ context: 'lint' }, { context: 'Version bump guard' }],
      },
      required_pull_request_reviews: { required_approving_review_count: 0 },
      allow_force_pushes: { enabled: false },
      enforce_admins: { enabled: true },
    }
    assert.deepEqual(classifyProtection({ code: 0, stdout: JSON.stringify(body) }), {
      kind: 'present',
      requiredChecks: ['Unit tests', 'Version bump guard', 'lint'],
      prRequired: true,
      forcePushesOff: true,
      enforceAdmins: true,
      signaturesRequired: false,
      strict: true,
      deletionsOff: true,
      noApprovalNeeded: true,
      carry: CARRY_OFF,
    })
  })

  test('signaturesRequired is true only when required_signatures.enabled is true', () => {
    const read = (body) => classifyProtection({ code: 0, stdout: JSON.stringify(body) }).signaturesRequired
    assert.deepEqual(
      [read({ required_signatures: { enabled: true } }), read({ required_signatures: { enabled: false } }), read({})],
      [true, false, false]
    )
  })

  test('enforce_admins counts only when enabled is true', () => {
    const off = classifyProtection({ code: 0, stdout: JSON.stringify({ enforce_admins: { enabled: false } }) })
    const absent = classifyProtection({ code: 0, stdout: '{}' })
    assert.equal(off.enforceAdmins, false)
    assert.equal(absent.enforceAdmins, false)
  })

  test('strict is true only when required_status_checks.strict is true, and a null block is false', () => {
    const on = classifyProtection({ code: 0, stdout: JSON.stringify({ required_status_checks: { strict: true } }) })
    const off = classifyProtection({ code: 0, stdout: JSON.stringify({ required_status_checks: { strict: false } }) })
    const nul = classifyProtection({ code: 0, stdout: JSON.stringify({ required_status_checks: null }) })
    assert.deepEqual([on.strict, off.strict, nul.strict], [true, false, false])
  })

  test('deletions are on only when allow_deletions.enabled is true', () => {
    const on = classifyProtection({ code: 0, stdout: JSON.stringify({ allow_deletions: { enabled: true } }) })
    const absent = classifyProtection({ code: 0, stdout: '{}' })
    assert.deepEqual([on.deletionsOff, absent.deletionsOff], [false, true])
  })

  test('no approval is needed only at count 0 with no code-owner review and no last-push approval', () => {
    const body = (rpr) => JSON.stringify({ required_pull_request_reviews: rpr })
    const at = (rpr) => classifyProtection({ code: 0, stdout: body(rpr) }).noApprovalNeeded
    assert.equal(at({ required_approving_review_count: 0 }), true)
    assert.equal(at({}), true)
    assert.equal(at({ required_approving_review_count: 1 }), false)
    assert.equal(at({ required_approving_review_count: 0, require_code_owner_reviews: true }), false)
    assert.equal(at({ required_approving_review_count: 0, require_last_push_approval: true }), false)
  })

  test('carry holds the six values Apply copies over', () => {
    const body = {
      required_pull_request_reviews: { dismiss_stale_reviews: true },
      required_linear_history: { enabled: true },
      required_conversation_resolution: { enabled: true },
      block_creations: { enabled: true },
      lock_branch: { enabled: true },
      allow_fork_syncing: { enabled: true },
    }
    const got = classifyProtection({ code: 0, stdout: JSON.stringify(body) })
    assert.deepEqual(got.carry, {
      required_linear_history: true,
      required_conversation_resolution: true,
      block_creations: true,
      lock_branch: true,
      allow_fork_syncing: true,
      dismiss_stale_reviews: true,
    })
  })

  test('a PR is not required when required_pull_request_reviews is null or absent', () => {
    for (const body of [{ required_pull_request_reviews: null }, {}]) {
      const got = classifyProtection({ code: 0, stdout: JSON.stringify(body) })
      assert.equal(got.prRequired, false)
      assert.deepEqual(got.requiredChecks, [])
    }
  })

  test('force pushes are on only when allow_force_pushes.enabled is true', () => {
    const on = classifyProtection({ code: 0, stdout: JSON.stringify({ allow_force_pushes: { enabled: true } }) })
    const absent = classifyProtection({ code: 0, stdout: '{}' })
    assert.equal(on.forcePushesOff, false)
    assert.equal(absent.forcePushesOff, true)
  })

  test('404 Branch not protected is none', () => {
    const stdout = JSON.stringify({ message: 'Branch not protected', status: '404' })
    assert.deepEqual(classifyProtection({ code: 1, stdout }), { kind: 'none' })
  })

  test('404 Branch not found (an empty repo) is none', () => {
    const stdout = JSON.stringify({ message: 'Branch not found', status: '404' })
    assert.deepEqual(classifyProtection({ code: 1, stdout }), { kind: 'none' })
  })

  test('403 asking for a plan upgrade is not available on the current plan', () => {
    const upgrade = JSON.stringify({
      message: 'Upgrade to GitHub Pro or make this repository public to enable this feature.',
      status: '403',
    })
    assert.equal(classifyProtection({ code: 1, stdout: upgrade }).kind, 'unavailable')
  })

  test('any other failure is an error that carries the message, never none or blocked', () => {
    for (const [status, message] of [
      ['404', 'Not Found'],
      ['403', 'Resource not accessible by integration'],
      ['500', 'Server Error'],
    ]) {
      const got = classifyProtection({ code: 1, stdout: JSON.stringify({ message, status }) })
      assert.equal(got.kind, 'error')
      assert.match(got.message, new RegExp(message))
    }
  })

  test('unparseable output on failure is an error, not a crash', () => {
    const got = classifyProtection({ code: 1, stdout: '', stderr: 'gh: network down' })
    assert.equal(got.kind, 'error')
    assert.match(got.message, /network down/)
  })
})

// ---------------------------------------------------------------------------
// countTestFiles / hasPipelineLabels
// ---------------------------------------------------------------------------
describe('countTestFiles', () => {
  test('matches each documented file name pattern', () => {
    const paths = [
      'src/a.test.js',
      'src/b.spec.ts',
      'tests/test_c.py',
      'pkg/d_test.py',
      'pkg/e_test.go',
      'Tests/AppTests/ModelTests.swift',
      'app/src/test/FooTest.kt',
      'app/src/test/BarTests.java',
      'Lib/BazTest.cs',
      'spec/models/user_spec.rb',
    ]
    assert.equal(countTestFiles(paths), 10)
  })

  test('counts file names, not folders, so fixtures under __tests__ are skipped', () => {
    const paths = ['__tests__/fixtures/data.json', 'tests/helpers.py', 'src/index.js', 'spec/README.md']
    assert.equal(countTestFiles(paths), 0)
  })

  test('does not count a workflow file or a bare Test name', () => {
    assert.equal(countTestFiles(['.github/workflows/ci.yml', 'Test.swift', 'contest.py']), 0)
  })
})

describe('hasPipelineLabels', () => {
  test('needs both in-progress and needs-human', () => {
    assert.equal(hasPipelineLabels(['in-progress', 'needs-human', 'bug']), true)
    assert.equal(hasPipelineLabels(['in-progress', 'phase:developer']), false)
    assert.equal(hasPipelineLabels(['needs-human']), false)
    assert.equal(hasPipelineLabels([]), false)
  })
})

// ---------------------------------------------------------------------------
// workflowTriggers (issue #579)
// ---------------------------------------------------------------------------
const CARRY_FALSE = {
  required_linear_history: false,
  required_conversation_resolution: false,
  block_creations: false,
  lock_branch: false,
  allow_fork_syncing: false,
  dismiss_stale_reviews: false,
}
// The six labels apply creates. The values are copied here on
// purpose: a change to the script's table has to show up as a test failure.
const LABELS = [
  { name: 'size:S', color: 'c2e0c6', description: 'Under 1 hour. One focused change.' },
  { name: 'size:M', color: 'BFD4F2', description: '1 to 3 hours.' },
  { name: 'size:L', color: 'F9D0C4', description: '4 to 6 hours. Split or checkpoint.' },
  { name: 'size:XL', color: 'D93F0B', description: 'About 8 hours. Too big. Split it.' },
  { name: 'in-progress', color: 'FBCA04', description: 'Package dispatched by /kickoff; resume, do not restart.' },
  { name: 'needs-human', color: 'B60205', description: 'Agent loop exhausted or blocked; human decision needed.' },
]
// A label as GitHub reports it, with the fields Apply compares.
const have = (l, over = {}) => ({ name: l.name, color: l.color, description: l.description, ...over })
const PROTECTED = {
  kind: 'present',
  requiredChecks: ['Unit tests'],
  prRequired: true,
  forcePushesOff: true,
  enforceAdmins: true,
  strict: false,
  deletionsOff: true,
  noApprovalNeeded: true,
  carry: CARRY_FALSE,
}
const baseFacts = (over = {}) => ({
  visibility: 'public',
  allowAutoMerge: true,
  allowSquashMerge: true,
  protection: PROTECTED,
  prCheckNames: ['Unit tests'],
  olderCheckNames: [],
  ciChecks: ['Unit tests'],
  testFileCount: 5,
  pipelineLabels: false,
  labels: [],
  ...over,
})
const NO_CI = { ciChecks: [], prCheckNames: [], olderCheckNames: [], protection: { ...PROTECTED, requiredChecks: [] } }

// One entry per case that the plan must tell apart.
const FIXTURES = {
  'fully set up': baseFacts(),
  'no protection': baseFacts({ protection: { kind: 'none' } }),
  'PR not required': baseFacts({ protection: { ...PROTECTED, prRequired: false } }),
  'approving count above 0': baseFacts({ protection: { ...PROTECTED, noApprovalNeeded: false } }),
  'force pushes on': baseFacts({ protection: { ...PROTECTED, forcePushesOff: false } }),
  'deletion on': baseFacts({ protection: { ...PROTECTED, deletionsOff: false } }),
  'not applied to admins': baseFacts({ protection: { ...PROTECTED, enforceAdmins: false } }),
  'strict on': baseFacts({ protection: { ...PROTECTED, strict: true } }),
  'auto merge off': baseFacts({ allowAutoMerge: false }),
  'squash off': baseFacts({ allowSquashMerge: false }),
  'check not required': baseFacts({ ciChecks: ['Unit tests', 'lint'], prCheckNames: ['Unit tests', 'lint'] }),
  'required check no longer runs': baseFacts({
    ...NO_CI,
    testFileCount: 0,
    protection: { ...PROTECTED, requiredChecks: ['Gone'] },
  }),
  'needs CI first': baseFacts(NO_CI),
  blocked: baseFacts({ protection: { kind: 'unavailable', message: 'Upgrade to GitHub Pro' }, allowAutoMerge: false }),
  'verdicts on, not required': baseFacts({ pipelineLabels: true }),
  'verdicts on, required': baseFacts({
    pipelineLabels: true,
    protection: { ...PROTECTED, requiredChecks: ['Unit tests', 'orchestrai/review'] },
  }),
  'copied fields set': baseFacts({
    protection: {
      ...PROTECTED,
      carry: {
        required_linear_history: true,
        required_conversation_resolution: true,
        block_creations: true,
        lock_branch: true,
        allow_fork_syncing: true,
        dismiss_stale_reviews: true,
      },
    },
  }),
}

describe('planChanges', () => {
  test('fully set up has no changes', () => {
    const got = planChanges(baseFacts())
    assert.equal(got.blocked, null)
    assert.equal(got.needsCi, false)
    assert.deepEqual(got.changes, [])
    assert.deepEqual(got.requiredChecks, ['Unit tests'])
    assert.deepEqual(got.notRequired, [])
    assert.deepEqual(got.layers, ['base', 'ci'])
  })

  test('no protection lists every protection item, in order, then the settings', () => {
    const got = planChanges(baseFacts({ protection: { kind: 'none' }, allowAutoMerge: false, allowSquashMerge: false }))
    assert.deepEqual(got.changes, [
      'branch protection',
      'PR required',
      'force pushes off',
      'deletion off',
      'applies to admins',
      'required check: Unit tests',
      'auto merge on',
      'squash merge allowed',
    ])
  })

  test('PR not required', () => {
    assert.deepEqual(planChanges(FIXTURES['PR not required']).changes, ['PR required'])
  })

  test('approving count above 0 is listed only when a PR is already required', () => {
    assert.deepEqual(planChanges(FIXTURES['approving count above 0']).changes, ['no approving review required'])
    const notRequired = baseFacts({ protection: { ...PROTECTED, prRequired: false, noApprovalNeeded: false } })
    assert.deepEqual(planChanges(notRequired).changes, ['PR required'])
  })

  test('code-owner review on counts as an approval still needed', () => {
    const protection = classifyProtection({
      code: 0,
      stdout: JSON.stringify({
        required_status_checks: { strict: false, contexts: ['Unit tests'] },
        required_pull_request_reviews: { required_approving_review_count: 0, require_code_owner_reviews: true },
        allow_force_pushes: { enabled: false },
        enforce_admins: { enabled: true },
      }),
    })
    assert.deepEqual(planChanges(baseFacts({ protection })).changes, ['no approving review required'])
  })

  test('force pushes on', () => {
    assert.deepEqual(planChanges(FIXTURES['force pushes on']).changes, ['force pushes off'])
  })

  test('deletion on', () => {
    assert.deepEqual(planChanges(FIXTURES['deletion on']).changes, ['deletion off'])
  })

  test('rule not applied to admins', () => {
    assert.deepEqual(planChanges(FIXTURES['not applied to admins']).changes, ['applies to admins'])
  })

  test('strict on is turned off, and strict off or no protection lists nothing for it', () => {
    assert.deepEqual(planChanges(FIXTURES['strict on']).changes, ['up to date off'])
    assert.deepEqual(planChanges(baseFacts()).changes, [])
    assert.ok(!planChanges(baseFacts({ protection: { kind: 'none' } })).changes.some((c) => /up to date/.test(c)))
  })

  test('a null required_status_checks block reads as not strict and no checks required', () => {
    const protection = classifyProtection({
      code: 0,
      stdout: JSON.stringify({
        required_status_checks: null,
        required_pull_request_reviews: {},
        allow_force_pushes: { enabled: false },
        enforce_admins: { enabled: true },
      }),
    })
    assert.deepEqual(planChanges(baseFacts({ protection })).changes, ['required check: Unit tests'])
  })

  test('auto merge off', () => {
    assert.deepEqual(planChanges(FIXTURES['auto merge off']).changes, ['auto merge on'])
  })

  test('squash off', () => {
    assert.deepEqual(planChanges(FIXTURES['squash off']).changes, ['squash merge allowed'])
  })

  test('a current check that is not required', () => {
    const got = planChanges(FIXTURES['check not required'])
    assert.deepEqual(got.changes, ['required check: lint'])
    assert.deepEqual(got.requiredChecks, ['Unit tests', 'lint'])
  })

  test('a required check that no longer runs is dropped, and named when older PRs show it', () => {
    const facts = baseFacts({
      ciChecks: ['Unit tests'],
      prCheckNames: ['Unit tests', 'Version bump guard'],
      olderCheckNames: ['Unit tests', 'Version bump guard'],
      protection: { ...PROTECTED, requiredChecks: ['Unit tests', 'Version bump guard'] },
    })
    const got = planChanges(facts)
    assert.deepEqual(got.changes, ['stop requiring: Version bump guard'])
    assert.deepEqual(got.requiredChecks, ['Unit tests'])
    assert.deepEqual(got.notRequired, ['Version bump guard'])
  })

  test('a name seen only on older PRs that is not required is no change, but is named', () => {
    const got = planChanges(baseFacts({ olderCheckNames: ['Unit tests', 'Zeta', 'Alpha'] }))
    assert.deepEqual(got.changes, [])
    assert.deepEqual(got.notRequired, ['Alpha', 'Zeta'])
  })

  test('notRequired comes from the older PRs only, not from the display list of every PR', () => {
    const got = planChanges(baseFacts({ prCheckNames: ['Unit tests', 'Newer only'], olderCheckNames: [] }))
    assert.deepEqual(got.notRequired, [])
  })

  test('test files with no current checks need CI first', () => {
    const got = planChanges(FIXTURES['needs CI first'])
    assert.equal(got.needsCi, true)
    assert.deepEqual(got.changes, [])
    assert.deepEqual(got.layers, ['base'])
  })

  test('protection not available is blocked, even with other gaps, and leaves protection items out', () => {
    const got = planChanges(FIXTURES.blocked)
    assert.match(got.blocked, /not available on the current plan/)
    assert.deepEqual(got.changes, ['auto merge on'])
  })

  test('the verdicts layer follows the pipeline labels', () => {
    const off = planChanges(baseFacts({ pipelineLabels: false }))
    assert.equal(off.layers.includes('verdicts'), false)
    const on = planChanges(FIXTURES['verdicts on, not required'])
    assert.deepEqual(on.layers, ['base', 'ci', 'verdicts'])
    assert.deepEqual(on.requiredChecks, ['Unit tests', 'orchestrai/review'])
    assert.deepEqual(on.changes, ['required check: orchestrai/review'])
  })

  test('a repo that still requires orchestrai/test plans to stop requiring it', () => {
    const got = planChanges(
      baseFacts({
        ciChecks: ['tests'],
        pipelineLabels: true,
        protection: { ...PROTECTED, requiredChecks: ['tests', 'orchestrai/review', 'orchestrai/test'] },
      })
    )
    assert.deepEqual(got.requiredChecks, ['orchestrai/review', 'tests'])
    assert.deepEqual(got.changes, ['stop requiring: orchestrai/test'])
  })

  test('no tests and no checks sets the verdicts-only flag and the base layer', () => {
    const got = planChanges(baseFacts({ ...NO_CI, testFileCount: 0 }))
    assert.deepEqual(got.flags, ['agent verdicts only, short track off'])
    assert.deepEqual(got.layers, ['base'])
    assert.deepEqual(got.changes, [])
  })

  test('no PRs at all asks for no checks and does not need CI when there are no tests', () => {
    const got = planChanges(baseFacts({ ...NO_CI, testFileCount: 0, prCount: 0 }))
    assert.equal(got.needsCi, false)
    assert.deepEqual(got.requiredChecks, [])
  })

  test('copied fields set cause no change', () => {
    assert.deepEqual(planChanges(FIXTURES['copied fields set']).changes, [])
  })
})

describe('evaluate', () => {
  test('fully set up', () => {
    const got = evaluate(baseFacts())
    assert.equal(got.state, 'set up')
    assert.deepEqual(got.missing, [])
    assert.deepEqual(got.flags, [])
    assert.deepEqual(got.layers, ['base', 'ci'])
    assert.deepEqual(got.notRequired, [])
  })

  test('no protection: not set up, with the base items missing', () => {
    const got = evaluate(baseFacts({ ...NO_CI, protection: { kind: 'none' } }))
    assert.equal(got.state, 'not set up')
    assert.deepEqual(got.missing.slice(0, 3), ['branch protection', 'PR required', 'force pushes off'])
  })

  test('the missing list is the change list, plus needs CI first when it applies', () => {
    for (const [name, facts] of Object.entries(FIXTURES)) {
      const plan = planChanges(facts)
      const expected = plan.needsCi ? [...plan.changes, 'needs CI first'] : plan.changes
      assert.deepEqual(evaluate(facts).missing, expected, name)
    }
  })

  test('the new items show as missing', () => {
    assert.deepEqual(evaluate(FIXTURES['not applied to admins']).missing, ['applies to admins'])
    assert.deepEqual(evaluate(FIXTURES['strict on']).missing, ['up to date off'])
    assert.deepEqual(evaluate(FIXTURES['squash off']).missing, ['squash merge allowed'])
    assert.deepEqual(evaluate(FIXTURES['deletion on']).missing, ['deletion off'])
    assert.deepEqual(evaluate(FIXTURES['approving count above 0']).missing, ['no approving review required'])
  })

  test('test files but no PR checks: not set up, needs CI first', () => {
    const got = evaluate(FIXTURES['needs CI first'])
    assert.equal(got.state, 'not set up')
    assert.deepEqual(got.missing, ['needs CI first'])
    assert.deepEqual(got.layers, ['base'])
  })

  test('no tests and no PR checks prints the agent-verdicts flag', () => {
    const got = evaluate(baseFacts({ ...NO_CI, testFileCount: 0 }))
    assert.equal(got.state, 'set up')
    assert.deepEqual(got.flags, ['agent verdicts only, short track off'])
  })

  test('no tests but PR checks present prints the second flag and keeps the CI layer', () => {
    const got = evaluate(baseFacts({ testFileCount: 0 }))
    assert.deepEqual(got.flags, ['no tests, short track off'])
    assert.deepEqual(got.layers, ['base', 'ci'])
    assert.equal(got.state, 'set up')
  })

  test('a truncated tree with zero matches so far prints no no-tests flag', () => {
    const got = evaluate(baseFacts({ testFileCount: 0, testFilesTruncated: true }))
    assert.deepEqual(got.flags, [])
  })

  test('protection not available on the plan is blocked, even when other things are missing', () => {
    const got = evaluate(
      baseFacts({
        visibility: 'private',
        protection: { kind: 'unavailable', message: 'Upgrade to GitHub Pro' },
        allowAutoMerge: false,
        ciChecks: [],
        prCheckNames: [],
      })
    )
    assert.equal(got.state, 'blocked')
    assert.match(got.reason, /not available on the current plan/)
    assert.deepEqual(got.missing, ['auto merge on', 'needs CI first'])
  })

  test('the verdicts layer applies only when the pipeline labels exist', () => {
    const off = evaluate(baseFacts({ pipelineLabels: false }))
    assert.equal(off.layers.includes('verdicts'), false)
    assert.equal(off.state, 'set up')

    const on = evaluate(FIXTURES['verdicts on, not required'])
    assert.deepEqual(on.layers, ['base', 'ci', 'verdicts'])
    assert.equal(on.state, 'not set up')
    assert.deepEqual(on.missing, ['required check: orchestrai/review'])
  })

  test('verdicts layer is met when the review context is required', () => {
    assert.equal(evaluate(FIXTURES['verdicts on, required']).state, 'set up')
  })

  test('carries notRequired through for the renderer', () => {
    assert.deepEqual(evaluate(baseFacts({ olderCheckNames: ['Unit tests', 'Old'] })).notRequired, ['Old'])
  })
})

// ---------------------------------------------------------------------------
// collect: the whole run against a fake runner, with the guard in the path
// ---------------------------------------------------------------------------
describe('collect', () => {
  const json = (value) => ({ code: 0, stdout: JSON.stringify(value), stderr: '' })
  const fail = (status, message) => ({
    code: 1,
    stdout: JSON.stringify({ message, status: String(status) }),
    stderr: `gh: ${message} (HTTP ${status})`,
  })

  const repo = (owner, name, extra = {}) => ({
    full_name: `${owner}/${name}`,
    name,
    owner: { login: owner },
    archived: false,
    ...extra,
  })

  const tree = (paths, extra = {}) => json({ tree: paths.map((path) => ({ path, type: 'blob' })), ...extra })

  const check = (name) => ({ __typename: 'CheckRun', name, status: 'COMPLETED', conclusion: 'SUCCESS' })
  const pr = (number, rollup, isDraft = false) => ({ number, isDraft, statusCheckRollup: rollup })

  // Keyed by the joined args, so any call outside this set fails loudly.
  const responses = {
    '--version': { code: 0, stdout: 'gh version 2.103.3 (2026-10-26)\n', stderr: '' },
    'api user': json({ login: 'octo' }),
    'api --paginate --slurp user/repos?affiliation=owner&per_page=100': json([
      [repo('octo', 'widget-api'), repo('octo', 'private-notes')],
      [repo('octo', 'blank-repo'), repo('octo', 'old-stuff', { archived: true }), repo('some-org', 'shared')],
    ]),

    // A tidy public repo, fully set up.
    'api repos/octo/widget-api': json({ private: false, allow_auto_merge: true, allow_squash_merge: true, default_branch: 'main' }),
    'api repos/octo/widget-api/branches/main/protection': json({
      required_status_checks: { strict: false, contexts: ['Unit tests'] },
      required_pull_request_reviews: { required_approving_review_count: 0 },
      allow_deletions: { enabled: false },
      allow_force_pushes: { enabled: false },
      enforce_admins: { enabled: true },
    }),
    'pr list --repo octo/widget-api --state all --limit 10 --json number,isDraft,state,headRefName,statusCheckRollup': json([
      pr(12, [check('Unit tests')]),
      pr(11, [check('Unit tests'), check('Version bump guard')]),
    ]),
    'api repos/octo/widget-api/git/trees/main?recursive=1': tree(['src/a.js', 'src/a.test.js']),
    'api --paginate --slurp repos/octo/widget-api/labels?per_page=100': json([[{ name: 'bug' }]]),

    // A private repo on a plan with no protection. It has a workflow file but
    // its PRs show no checks, so the CI layer must not apply.
    'api repos/octo/private-notes': json({ private: true, allow_auto_merge: false, allow_squash_merge: true, default_branch: 'main' }),
    'api repos/octo/private-notes/branches/main/protection': fail(
      403,
      'Upgrade to GitHub Pro or make this repository public to enable this feature.'
    ),
    'pr list --repo octo/private-notes --state all --limit 10 --json number,isDraft,state,headRefName,statusCheckRollup': json([
      pr(3, []),
    ]),
    'api repos/octo/private-notes/git/trees/main?recursive=1': tree(['.github/workflows/ci.yml', 'notes.md']),
    'api --paginate --slurp repos/octo/private-notes/labels?per_page=100': json([
      [{ name: 'in-progress' }],
      [{ name: 'needs-human' }],
    ]),

    // An empty repo: no branch yet, and the tree endpoint answers 409.
    'api repos/octo/blank-repo': json({ private: false, allow_auto_merge: false, allow_squash_merge: false, default_branch: 'main' }),
    'api repos/octo/blank-repo/branches/main/protection': fail(404, 'Branch not found'),
    'pr list --repo octo/blank-repo --state all --limit 10 --json number,isDraft,state,headRefName,statusCheckRollup': json([]),
    'api repos/octo/blank-repo/git/trees/main?recursive=1': fail(409, 'Git Repository is empty.'),
    'api --paginate --slurp repos/octo/blank-repo/labels?per_page=100': json([[]]),
  }

  const expectedPerRepo = (name) => [
    `api repos/octo/${name}`,
    `api repos/octo/${name}/branches/main/protection`,
    `pr list --repo octo/${name} --state all --limit 10 --json number,isDraft,state,headRefName,statusCheckRollup`,
    `api repos/octo/${name}/git/trees/main?recursive=1`,
    `api --paginate --slurp repos/octo/${name}/labels?per_page=100`,
  ]

  test('Check reports the machine mark separately from protection', () => {
    let reads = 0
    const state = { stateDir: '/state', local: { read(path) {
      assert.equal(path, '/state/local-repos.json')
      reads++
      return '{"repos":["OCTO/widget-api","octo/blank-repo"]}'
    } } }
    const report = render(collect(recordingRunner().run, state))
    assert.equal(reads, 1)
    assert.match(report, /octo\/widget-api: set up\n  machine mark: present/)
    assert.match(report, /blank-repo: not set up\n  machine mark: present[^]*?protection: none/)
    assert.match(report, /private-notes: blocked\n  machine mark: missing/)
    assert.doesNotMatch(report, /pipeline labels|auto merge|squash merge|needs CI first/)
    const unmarked = render(collect(recordingRunner().run))
    assert.match(unmarked, /widget-api: not set up\n  machine mark: missing[^]*?protection: present/)
  })

  function recordingRunner(table = responses) {
    const calls = []
    const inputs = []
    const run = (args, input) => {
      calls.push(args)
      inputs.push(input)
      const key = args.join(' ')
      if (!(key in table)) throw new Error(`unexpected gh call: ${key}`)
      return table[key]
    }
    return { run, calls, inputs }
  }

  test('every call passes the read-only guard and the call set is exactly the expected one', () => {
    const { run, calls, inputs } = recordingRunner()
    collect(run)
    assert.deepEqual(inputs.filter((i) => i !== undefined), [], 'a read carried an input body')
    for (const args of calls) assert.equal(isReadOnly(args), true, `not read-only: ${args.join(' ')}`)
    assert.deepEqual(
      calls.map((a) => a.join(' ')).sort(),
      [
        '--version',
        'api user',
        'api --paginate --slurp user/repos?affiliation=owner&per_page=100',
        ...expectedPerRepo('widget-api'),
        ...expectedPerRepo('private-notes'),
        ...expectedPerRepo('blank-repo'),
      ].sort()
    )
  })

  test('the guard wraps the runner and stops a write before the runner sees it', () => {
    const seen = []
    const call = guarded((args) => {
      seen.push(args)
      return json({})
    })
    call(['api', 'user'])
    assert.throws(() => call(['api', '-X', 'POST', 'repos/octo/widget-api/labels']), /not read-only/)
    assert.throws(() => call(['api', 'repos/octo/widget-api', '-f', 'name=x']), /not read-only/)
    assert.deepEqual(seen, [['api', 'user']])
  })

  test('collect sends calls through the guard: a rejected call never reaches the runner', () => {
    // A repo whose full_name is `--web` makes the pull request call `pr list --repo --web ...`,
    // which the guard refuses because a flag value starts with a dash.
    const table = {
      ...responses,
      'api --paginate --slurp user/repos?affiliation=owner&per_page=100': json([[repo('octo', '--web', { full_name: '--web' })]]),
      'api repos/--web': json({ private: false, allow_auto_merge: true, default_branch: 'main' }),
      'api repos/--web/branches/main/protection': fail(404, 'Branch not protected'),
    }
    const { run, calls } = recordingRunner(table)
    const result = collect(run)
    assert.equal(
      calls.some((args) => args[0] === 'pr'),
      false,
      'the runner received the rejected pr list call'
    )
    assert.equal(result.entries.length, 1)
    assert.equal(result.entries[0].repo, '--web')
    assert.equal(result.entries[0].result, undefined)
    assert.match(result.entries[0].error, /not read-only/)
    assert.match(render(result), /^--web: could not read: refusing a call that is not read-only/m)
  })

  test('one entry per owned, unarchived repo, with the expected states', () => {
    const { run } = recordingRunner()
    const result = collect(run)
    assert.equal(result.login, 'octo')
    assert.deepEqual(
      result.entries.map((e) => [e.repo, e.result.state]),
      [
        ['octo/widget-api', 'not set up'],
        ['octo/private-notes', 'blocked'],
        ['octo/blank-repo', 'not set up'],
      ]
    )
  })

  test('the newest PR decides the checks, and a name only on an older PR is named but not an error', () => {
    const widget = collect(recordingRunner().run).entries.find((e) => e.repo === 'octo/widget-api')
    assert.deepEqual(widget.facts.ciChecks, ['Unit tests'])
    assert.deepEqual(widget.facts.prCheckNames, ['Unit tests', 'Version bump guard'])
    assert.deepEqual(widget.result.notRequired, [])
    assert.equal(widget.result.state, 'not set up')
    assert.equal(widget.facts.allowSquashMerge, true)
  })

  describe('local requirements stay independent of observed PR history', () => {
    const running = (name) => ({ __typename: 'CheckRun', name, status: 'IN_PROGRESS', conclusion: null })
    const widgetWith = (prs, treeOverride) => {
      const key = 'pr list --repo octo/widget-api --state all --limit 10 --json number,isDraft,state,headRefName,statusCheckRollup'
      const table = { ...responses, [key]: json(prs), ...treeOverride }
      return collect(recordingRunner(table).run).entries.find((e) => e.repo === 'octo/widget-api')
    }

    test('a name only on a newer PR that is still running is not listed', () => {
      const widget = widgetWith([pr(13, [check('Unit tests'), running('lint')]), pr(12, [check('Unit tests')])])
      assert.deepEqual(widget.facts.ciChecks, ['Unit tests'])
      assert.deepEqual(widget.facts.prCheckNames, ['Unit tests', 'lint'])
      assert.deepEqual(widget.result.notRequired, [])
    })

    test('a name only on a newer draft PR is not listed', () => {
      const widget = widgetWith([pr(13, [check('Unit tests'), check('lint')], true), pr(12, [check('Unit tests')])])
      assert.deepEqual(widget.result.notRequired, [])
    })

    describe('the CI setup PR', () => {
      const setup = (state, rollup) => ({ ...pr(13, rollup), state, headRefName: 'orchestrai/ci-setup' })

      test('an open CI PR whose tests failed adds no CI requirement', () => {
        const widget = widgetWith([setup('OPEN', [{ ...check('tests'), conclusion: 'FAILURE' }])])
        assert.deepEqual(widget.facts.ciChecks, [])
        assert.deepEqual(widget.result.missing, [])
      })

      const widgetTree = (paths, opts) => ({ 'api repos/octo/widget-api/git/trees/main?recursive=1': tree(paths, opts) })
      const CI_YML = '.github/workflows/ci.yml'

      test('a merged CI PR is the deciding PR', () => {
        const widget = widgetWith([setup('MERGED', [check('tests')])], widgetTree(['src/a.js', 'src/a.test.js', CI_YML]))
        assert.deepEqual(widget.facts.ciChecks, ['tests'])
      })

      test('a merged CI PR with no ci.yml on the default branch adds no CI requirement', () => {
        const widget = widgetWith([setup('MERGED', [check('tests')])])
        assert.deepEqual(widget.facts.ciChecks, [])
        assert.deepEqual(widget.result.missing, [])
        assert.equal(widget.result.state, 'not set up')
      })

      test('a merged CI PR is not counted when the tree is truncated, even with ci.yml listed', () => {
        const widget = widgetWith(
          [setup('MERGED', [check('tests')])],
          widgetTree(['src/a.test.js', CI_YML], { truncated: true })
        )
        assert.deepEqual(widget.facts.ciChecks, [])
      })
    })

    test('a name only on an older PR adds no requirement', () => {
      const widget = widgetWith([pr(13, [check('Unit tests')]), pr(12, [check('Unit tests'), check('Old')])])
      assert.deepEqual(widget.result.notRequired, [])
    })

    test('unsorted PRs do not change existing protection', () => {
      const widget = widgetWith([
        pr(12, [check('Unit tests')]),
        pr(14, [check('lint')], true),
        pr(13, [check('Unit tests'), running('e2e')]),
        pr(11, [check('Old')]),
      ])
      assert.deepEqual(widget.result.notRequired, [])
    })

    test('with no deciding PR nothing is listed', () => {
      const widget = widgetWith([pr(13, [running('lint')]), pr(12, [check('Old')], true)])
      assert.deepEqual(widget.facts.ciChecks, [])
      assert.deepEqual(widget.result.notRequired, [])
    })
  })

  test('a workflow file with empty PR rollups means no CI layer', () => {
    const { run } = recordingRunner()
    const notes = collect(run).entries.find((e) => e.repo === 'octo/private-notes')
    assert.deepEqual(notes.facts.prCheckNames, [])
    assert.equal(notes.facts.prCount, 1)
    assert.equal(notes.result.layers.includes('ci'), false)
    assert.equal(notes.result.layers.includes('verdicts'), false)
  })

  test('an empty repo counts as zero test files and none for protection', () => {
    const { run } = recordingRunner()
    const blank = collect(run).entries.find((e) => e.repo === 'octo/blank-repo')
    assert.equal(blank.facts.testFileCount, 0)
    assert.deepEqual(blank.facts.protection, { kind: 'none' })
    assert.deepEqual(blank.result.flags, [])
  })

  test('a truncated tree is reported as a lower bound', () => {
    const table = {
      ...responses,
      'api repos/octo/widget-api/git/trees/main?recursive=1': tree(['a.test.js', 'b.test.js'], { truncated: true }),
    }
    const widget = collect(recordingRunner(table).run).entries.find((e) => e.repo === 'octo/widget-api')
    assert.equal(widget.facts.testFileCount, 2)
    assert.equal(widget.facts.testFilesTruncated, true)
  })

  test('an unreadable protection response becomes an error entry, not a state', () => {
    const table = {
      ...responses,
      'api repos/octo/widget-api/branches/main/protection': fail(500, 'Server Error'),
    }
    const result = collect(recordingRunner(table).run)
    const widget = result.entries.find((e) => e.repo === 'octo/widget-api')
    assert.match(render(result), /widget-api: could not read:[^\n]*Server Error\n  machine mark: missing/)
    assert.match(widget.error, /Server Error/)
    assert.equal(widget.result, undefined)
    assert.equal(result.entries.length, 3)
  })
})

// ---------------------------------------------------------------------------
// render
// ---------------------------------------------------------------------------
describe('render', () => {
  const entry = (repo, result, facts = {}) => ({
    repo,
    facts: {
      visibility: 'public',
      allowAutoMerge: true,
      allowSquashMerge: true,
      protection: {
        kind: 'present',
        requiredChecks: ['Unit tests'],
        prRequired: true,
        forcePushesOff: true,
        enforceAdmins: true,
        strict: false,
      },
      pipelineLabels: false,
      prCount: 3,
      prCheckNames: ['Unit tests'],
      testFileCount: 4,
      ...facts,
    },
    result,
  })
  const setUp = { state: 'set up', missing: [], flags: [], layers: ['base', 'ci'] }

  test('prints a summary of counts per state and one block per repo', () => {
    const text = render({
      login: 'octo',
      entries: [
        entry('octo/a', { state: 'set up', missing: [], flags: [], layers: ['base', 'ci'] }),
        entry('octo/b', { state: 'not set up', missing: ['auto merge on'], flags: [], layers: ['base'] }),
        entry('octo/c', { state: 'blocked', reason: 'branch protection is not available on the current plan', missing: [], flags: [], layers: ['base'] }),
        { repo: 'octo/d', error: 'Server Error' },
      ],
    })
    assert.match(text, /4 repos/)
    assert.match(text, /1 set up, 1 not set up, 1 blocked, 1 could not read/)
    assert.match(text, /octo\/b: not set up/)
    assert.match(text, /missing: auto merge on/)
    assert.match(text, /octo\/c: blocked/)
    assert.match(text, /not available on the current plan/)
    assert.match(text, /octo\/d: could not read: Server Error/)
  })

  test('shows how many PRs were read next to the check names', () => {
    const text = render({
      login: 'octo',
      entries: [entry('octo/a', { state: 'set up', missing: [], flags: [], layers: ['base', 'ci'] })],
    })
    assert.match(text, /PR checks \(3 PRs read\): Unit tests/)
  })

  test('says none when PRs exist without checks, and shows the PR count for no PRs', () => {
    const result = { state: 'set up', missing: [], flags: [], layers: ['base'] }
    const some = render({ login: 'o', entries: [entry('o/a', result, { prCheckNames: [], prCount: 2 })] })
    const zero = render({ login: 'o', entries: [entry('o/a', result, { prCheckNames: [], prCount: 0 })] })
    assert.match(some, /PR checks \(2 PRs read\): none/)
    assert.match(zero, /PR checks \(0 PRs read\): none/)
  })

  test('prints "at least N" for a truncated tree and prints each flag', () => {
    const text = render({
      login: 'o',
      entries: [
        entry(
          'o/a',
          { state: 'set up', missing: [], flags: ['no tests, short track off'], layers: ['base'] },
          { testFileCount: 7, testFilesTruncated: true }
        ),
      ],
    })
    assert.match(text, /test files: at least 7/)
    assert.match(text, /flag: no tests, short track off/)
  })

  test('prints protection and required checks for a set-up repo', () => {
    const text = render({ login: 'o', entries: [entry('o/a', setUp)] })
    assert.match(text, /^ {2}protection: present$/m)
    assert.match(text, /^ {2}required checks: Unit tests$/m)
  })

  test('lists every required check, including one that never runs on PRs', () => {
    const protection = { kind: 'present', requiredChecks: ['Unit tests', 'stale-check'], prRequired: true, forcePushesOff: true, enforceAdmins: true, strict: false }
    const text = render({ login: 'o', entries: [entry('o/a', setUp, { protection })] })
    assert.match(text, /^ {2}required checks: Unit tests, stale-check$/m)
  })

  test('says none for required checks when protection has none', () => {
    const protection = { kind: 'present', requiredChecks: [], prRequired: true, forcePushesOff: true }
    const text = render({ login: 'o', entries: [entry('o/a', setUp, { protection })] })
    assert.match(text, /^ {2}protection: present$/m)
    assert.match(text, /^ {2}required checks: none$/m)
  })

  test('prints missing protection and empty required checks', () => {
    const text = render({
      login: 'o',
      entries: [
        entry('o/a', { state: 'not set up', missing: ['branch protection'], flags: [], layers: ['base'] }, {
          protection: { kind: 'none' },
          allowAutoMerge: false,
          pipelineLabels: true,
        }),
      ],
    })
    assert.match(text, /^ {2}protection: none$/m)
    assert.match(text, /^ {2}required checks: none$/m)
  })

  test('prints protection as not available on the current plan', () => {
    const text = render({
      login: 'o',
      entries: [
        entry(
          'o/a',
          { state: 'blocked', reason: 'branch protection is not available on the current plan', missing: [], flags: [], layers: ['base'] },
          { protection: { kind: 'unavailable', message: 'Upgrade to GitHub Pro' } }
        ),
      ],
    })
    assert.match(text, /^ {2}protection: not available on the current plan$/m)
    assert.match(text, /^ {2}required checks: none$/m)
  })

  test('prints applies to admins and up to date required', () => {
    const strictOn = { kind: 'present', requiredChecks: [], prRequired: true, forcePushesOff: true, enforceAdmins: true, strict: true }
    const on = render({ login: 'o', entries: [entry('o/a', setUp, { protection: strictOn })] })
    assert.match(on, /^ {2}applies to admins: yes$/m)
    assert.match(on, /^ {2}up to date required: yes$/m)

    const protection = { kind: 'present', requiredChecks: [], prRequired: true, forcePushesOff: true, enforceAdmins: false, strict: false }
    const off = render({ login: 'o', entries: [entry('o/a', setUp, { protection, allowSquashMerge: false })] })
    assert.match(off, /^ {2}applies to admins: no$/m)
    assert.match(off, /^ {2}up to date required: no$/m)

    const none = render({ login: 'o', entries: [entry('o/a', setUp, { protection: { kind: 'none' } })] })
    assert.match(none, /^ {2}applies to admins: no$/m)
    assert.match(none, /^ {2}up to date required: no$/m)
  })

  test('leaves out the two protection lines when protection is not available', () => {
    const text = render({
      login: 'o',
      entries: [entry('o/a', { state: 'blocked', reason: 'x', missing: [], flags: [], layers: ['base'] }, { protection: { kind: 'unavailable' } })],
    })
    assert.doesNotMatch(text, /applies to admins/)
    assert.doesNotMatch(text, /up to date required/)
  })

  test('prints the not-required line only when names exist', () => {
    const some = render({ login: 'o', entries: [entry('o/a', { ...setUp, notRequired: ['A', 'B'] })] })
    assert.match(some, /^ {2}not required: no longer runs: A, B$/m)
    const none = render({ login: 'o', entries: [entry('o/a', { ...setUp, notRequired: [] })] })
    assert.doesNotMatch(none, /not required:/)
    assert.doesNotMatch(render({ login: 'o', entries: [entry('o/a', setUp)] }), /not required:/)
  })

  test('uses no em dashes', () => {
    const text = render({
      login: 'o',
      entries: [entry('o/a', { state: 'set up', missing: [], flags: [], layers: ['base'] })],
    })
    assert.equal(text.includes('—'), false)
  })
})

// ===========================================================================
// Apply (issue #481). Nothing below spawns gh: every call goes to a fake.
// ===========================================================================

const TARGET = { repo: 'octo/widget', branch: 'main' }

const labelPost = (l) => ({ method: 'POST', path: 'repos/octo/widget/labels', body: { name: l.name, color: l.color, description: l.description } })
const labelPatch = (l) => ({
  method: 'PATCH',
  path: `repos/octo/widget/labels/${encodeURIComponent(l.name)}`,
  body: { color: l.color, description: l.description },
})

// The PUT body Apply sends for a repo with no protection and one current check.
// A repo whose six labels are in place and whose protection already requires the review check, so
// what is left to write is only what a test changes.
const labeled = (over = {}) =>
  baseFacts({
    defaultBranch: 'main', labels: LABELS,
    pipelineLabels: true,
    protection: { ...PROTECTED, requiredChecks: ['Unit tests', 'orchestrai/review'] },
    ...over,
  })
const noProtection = labeled({ protection: { kind: 'none' }, allowAutoMerge: false, allowSquashMerge: false })

// ---------------------------------------------------------------------------
// buildWrites
// ---------------------------------------------------------------------------
describe('buildWrites', () => {
  const putBody = (over = {}) => ({
    required_status_checks: { strict: false, contexts: ['Unit tests'] },
    enforce_admins: true,
    required_pull_request_reviews: {
      required_approving_review_count: 0,
      require_code_owner_reviews: false,
      require_last_push_approval: false,
      dismiss_stale_reviews: false,
    },
    restrictions: null,
    allow_force_pushes: false,
    allow_deletions: false,
    required_linear_history: false,
    required_conversation_resolution: false,
    block_creations: false,
    lock_branch: false,
    allow_fork_syncing: false,
    ...over,
  })

  test('protection only: one PUT to the branch protection path', () => {
    const facts = { ...noProtection, allowAutoMerge: true, allowSquashMerge: true }
    assert.deepEqual(buildWrites(TARGET, facts), [
      { method: 'PUT', path: 'repos/octo/widget/branches/main/protection', body: putBody() },
    ])
  })

  test('copied values pass through into the PUT', () => {
    const facts = labeled({
      protection: {
        ...PROTECTED,
        prRequired: false,
        carry: {
          required_linear_history: true,
          required_conversation_resolution: true,
          block_creations: true,
          lock_branch: true,
          allow_fork_syncing: true,
          dismiss_stale_reviews: true,
        },
      },
    })
    const [put] = buildWrites(TARGET, facts)
    assert.equal(put.body.required_linear_history, true)
    assert.equal(put.body.required_conversation_resolution, true)
    assert.equal(put.body.block_creations, true)
    assert.equal(put.body.lock_branch, true)
    assert.equal(put.body.allow_fork_syncing, true)
    assert.equal(put.body.required_pull_request_reviews.dismiss_stale_reviews, true)
  })

})

describe('confirmToken', () => {
  const ops = buildWrites(TARGET, noProtection)

  test('is 12 hex characters and stable', () => {
    assert.match(confirmToken(TARGET, ops), /^[0-9a-f]{12}$/)
    assert.equal(confirmToken(TARGET, ops), confirmToken(TARGET, buildWrites(TARGET, noProtection)))
  })

  test('does not depend on key order', () => {
    const shuffled = ops.map((o) => ({ body: o.body, path: o.path, method: o.method }))
    assert.equal(confirmToken({ branch: 'main', repo: 'octo/widget' }, shuffled), confirmToken(TARGET, ops))
  })

  test('changes with the repo, the branch and the exact bodies', () => {
    const base = confirmToken(TARGET, ops)
    assert.notEqual(confirmToken({ ...TARGET, repo: 'octo/other' }, ops), base)
    assert.notEqual(confirmToken({ ...TARGET, branch: 'dev' }, ops), base)
    const more = buildWrites(TARGET, { ...noProtection, ciChecks: ['Unit tests', 'lint'] })
    assert.notEqual(confirmToken(TARGET, more), base)
  })

})

const CI_BRANCH = 'orchestrai/ci-setup'
const CI_FILE = '.github/workflows/ci.yml'
const CI_MESSAGE = 'ci: add the tests workflow'
const CI_TITLE = 'ci: add the tests workflow'
const CI_BODY =
  'Added by /tm-repo-guard apply. The guard merges this PR once the tests check passes, then makes tests a required check.'
const CI_TEXT = 'name: tests\non: [pull_request]\njobs:\n  tests:\n    runs-on: ubuntu-latest\n'
const BASE_SHA = 'a'.repeat(40)
const PR_SHA = 'b'.repeat(40)
const STALE_SHA = '1'.repeat(40)
const b64 = (text) => Buffer.from(text, 'utf8').toString('base64')

const CI_NO_PR = { text: CI_TEXT, pr: null }
const CI_WITH_PR = { text: CI_TEXT, pr: { number: 12, sha: PR_SHA } }

// One accepted call per CI write: the args, the input, and the context that must accept it.
const ciRef = {
  args: ['api', '-X', 'POST', 'repos/octo/widget/git/refs', '--input', '-'],
  body: { ref: `refs/heads/${CI_BRANCH}`, sha: BASE_SHA },
}
const ciFile = {
  args: ['api', '-X', 'PUT', `repos/octo/widget/contents/${CI_FILE}`, '--input', '-'],
  body: { message: CI_MESSAGE, content: b64(CI_TEXT), branch: CI_BRANCH },
}
const ciPull = {
  args: ['api', '-X', 'POST', 'repos/octo/widget/pulls', '--input', '-'],
  body: { title: CI_TITLE, head: CI_BRANCH, base: 'main', body: CI_BODY, draft: false },
}
const ciMerge = {
  args: ['api', '-X', 'PUT', 'repos/octo/widget/pulls/12/merge', '--input', '-'],
  body: { merge_method: 'squash', sha: PR_SHA },
}
const ciDelete = {
  args: ['api', '-X', 'DELETE', `repos/octo/widget/git/refs/heads/${CI_BRANCH}`],
  body: undefined,
}
const CI_WRITES = { ref: ciRef, file: ciFile, pull: ciPull, merge: ciMerge, delete: ciDelete }

// ---------------------------------------------------------------------------
// Write fence
// ---------------------------------------------------------------------------
describe('isAllowedWrite', () => {
  const [put] = buildWrites(TARGET, noProtection)
  const putArgs = writeArgs(put)
  const okPut = (over) => ({ ...put.body, ...over })

  test('accepts the exact protection PUT', () => {
    assert.equal(isAllowedWrite(putArgs, put.body, TARGET), true)
  })

  test('encodes the branch the same way the path builder does', () => {
    const target = { repo: 'octo/widget', branch: 'release/1' }
    const args = ['api', '-X', 'PUT', 'repos/octo/widget/branches/release%2F1/protection', '--input', '-']
    assert.equal(isAllowedWrite(args, put.body, target), true)
    assert.equal(isAllowedWrite(putArgs, put.body, target), false)
  })

  const refusedCalls = [
    ['another repo', ['api', '-X', 'PUT', 'repos/octo/other/branches/main/protection', '--input', '-']],
    ['another branch', ['api', '-X', 'PUT', 'repos/octo/widget/branches/dev/protection', '--input', '-']],
    ['DELETE on the protection path', ['api', '-X', 'DELETE', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    ['POST on the protection path', ['api', '-X', 'POST', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    ['--method= form', ['api', '--method=PUT', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    ['-XPUT form', ['api', '-XPUT', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    ['-f field', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection', '-f', 'a=b']],
    ['-F field', ['api', '-X', 'PATCH', 'repos/octo/widget', '-F', 'archived=true']],
    ['no --input', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection']],
    ['input from a file', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection', '--input', 'body.json']],
    ['an extra flag', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection', '--input', '-', '--paginate']],
    ['PATCH on another repo', ['api', '-X', 'PATCH', 'repos/octo/other', '--input', '-']],
    ['DELETE on the repo', ['api', '-X', 'DELETE', 'repos/octo/widget', '--input', '-']],
    ['PUT on the repo path', ['api', '-X', 'PUT', 'repos/octo/widget', '--input', '-']],
    // The path must match exactly: a longer path, a query string or a longer repo name is not the fenced path.
    ['PUT on a longer protection path', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection/required_status_checks/contexts', '--input', '-']],
    ['PUT with a query string', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection?x=1', '--input', '-']],
    ['PATCH on a longer repo name', ['api', '-X', 'PATCH', 'repos/octo/widget-x', '--input', '-']],
    ['PATCH on the protection path', ['api', '-X', 'PATCH', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    // Each of these has the right shape except for one of the three fixed
    // tokens (command, method flag, input flag), so dropping that check passes.
    ['another command, PATCH path', ['repo', '-X', 'PATCH', 'repos/octo/widget', '--input', '-']],
    ['another method flag, PATCH path', ['api', '-H', 'PATCH', 'repos/octo/widget', '--input', '-']],
    ['another input flag, PATCH path', ['api', '-X', 'PATCH', 'repos/octo/widget', '--jq', '-']],
    ['another command, PUT path', ['repo', '-X', 'PUT', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    ['another method flag, PUT path', ['api', '-H', 'PUT', 'repos/octo/widget/branches/main/protection', '--input', '-']],
    ['another input flag, PUT path', ['api', '-X', 'PUT', 'repos/octo/widget/branches/main/protection', '--jq', '-']],
    ['graphql', ['api', 'graphql', '--input', '-']],
    ['a status post', ['api', '-X', 'POST', 'repos/octo/widget/statuses/abc123', '--input', '-']],
    ['a labels post', ['api', '-X', 'POST', 'repos/octo/widget/labels', '--input', '-']],
    ['pr merge', ['pr', 'merge', '12', '--auto', '--squash']],
    ['repo edit', ['repo', 'edit', 'octo/widget', '--enable-auto-merge']],
    ['a plain read', ['api', 'repos/octo/widget']],
    ['no args', []],
  ]
  for (const [name, args] of refusedCalls) {
    test(`refuses ${name}`, () => {
      assert.equal(isAllowedWrite(args, put.body, TARGET), false)
      assert.equal(isAllowedWrite(args, { allow_auto_merge: true }, TARGET), false)
    })

    // The CI routes must not reopen anything the table above covers.
    test(`refuses ${name}, with a full CI context too`, () => {
      const bodies = [put.body, { allow_auto_merge: true }, ...Object.values(CI_WRITES).map((w) => w.body)]
      for (const body of bodies) assert.equal(isAllowedWrite(args, body, TARGET, CI_WITH_PR), false)
    })
  }

  const badPut = [
    ['an extra key', okPut({ name: 'renamed' })],
    ['a missing key', (({ lock_branch, ...rest }) => rest)(put.body)],
    ['enforce_admins off', okPut({ enforce_admins: false })],
    ['force pushes on', okPut({ allow_force_pushes: true })],
    ['deletions on', okPut({ allow_deletions: true })],
    ['restrictions set', okPut({ restrictions: { users: [], teams: [] } })],
    ['one approval', okPut({ required_pull_request_reviews: { ...put.body.required_pull_request_reviews, required_approving_review_count: 1 } })],
    ['code-owner review', okPut({ required_pull_request_reviews: { ...put.body.required_pull_request_reviews, require_code_owner_reviews: true } })],
    ['last-push approval', okPut({ required_pull_request_reviews: { ...put.body.required_pull_request_reviews, require_last_push_approval: true } })],
    ['an extra review key', okPut({ required_pull_request_reviews: { ...put.body.required_pull_request_reviews, bypass_pull_request_allowances: {} } })],
    ['no review block', okPut({ required_pull_request_reviews: null })],
    ['strict on', okPut({ required_status_checks: { strict: true, contexts: [] } })],
    ['checks next to contexts', okPut({ required_status_checks: { strict: false, contexts: [], checks: [] } })],
    ['an empty context name', okPut({ required_status_checks: { strict: false, contexts: [''] } })],
    ['contexts not an array', okPut({ required_status_checks: { strict: false, contexts: 'Unit tests' } })],
    ['a null status block', okPut({ required_status_checks: null })],
    ['a copied value that is not a boolean', okPut({ lock_branch: 'false' })],
    ['a non-boolean dismiss_stale_reviews', okPut({ required_pull_request_reviews: { ...put.body.required_pull_request_reviews, dismiss_stale_reviews: 'true' } })],
    ['a null body', null],
    ['an array body', []],
    ['a string body', '{}'],
  ]
  for (const [name, body] of badPut) {
    test(`refuses a PUT with ${name}`, () => {
      assert.equal(isAllowedWrite(putArgs, body, TARGET), false)
      assert.throws(() => writeGuarded(assert.fail, TARGET)(putArgs, body), /refusing/)
    })
  }

  test('the writer rejects every retired mutation including its former valid body', () => {
    const patch = { method: 'PATCH', path: 'repos/octo/widget', body: { allow_auto_merge: true } }
    const retired = [patch, labelPost(LABELS[0]), labelPatch(LABELS[0])].map(op => ({args: writeArgs(op), body: op.body}))
    const calls = []
    const write = writeGuarded((...args) => calls.push(args), TARGET, CI_WITH_PR)
    for (const {args, body} of [...retired, ...Object.values(CI_WRITES)]) {
      assert.equal(isAllowedWrite(args, body, TARGET, CI_WITH_PR), false)
      assert.throws(() => write(args, body), /refusing/)
    }
    assert.deepEqual(calls, [])
  })
})

describe('runApply', () => {
  const done = (name) => ({ __typename: 'CheckRun', name, status: 'COMPLETED', conclusion: 'SUCCESS' })
  const pr = (number, rollup, isDraft = false, extra = {}) => ({ number, isDraft, statusCheckRollup: rollup, ...extra })
  const pending = (name) => ({ __typename: 'CheckRun', name, status: 'IN_PROGRESS', conclusion: '' })
  const ok = (value) => ({ code: 0, stdout: JSON.stringify(value), stderr: '' })
  const fail = (status, message) => ({
    code: 1,
    stdout: JSON.stringify({ message, status: String(status) }),
    stderr: `gh: ${message} (HTTP ${status})`,
  })

  // A made-up account. `protection` is the GET shape, or null for a 404.
  function makeFake(over = {}) {
    const state = {
      login: 'octo',
      repo: {
        full_name: 'octo/widget',
        name: 'widget',
        owner: { login: 'octo', type: 'User' },
        archived: false,
        private: false,
        default_branch: 'main',
        allow_auto_merge: false,
        allow_squash_merge: false,
        ...over.repo,
      },
      version: over.version ?? { code: 0, stdout: 'gh version 2.103.3 (2026-10-26)\n', stderr: '' },
      protection: over.protection ?? null,
      protectionError: over.protectionError ?? null,
      prs: over.prs ?? [pr(12, [done('Unit tests')])],
      labels: over.labels ?? [{ name: 'bug' }],
      tree: over.tree ?? ['src/a.js', 'src/a.test.js'],
      treeTruncated: over.treeTruncated ?? false,
      failPut: over.failPut ?? null,
      calls: [],
      writes: [],
    }
    const repoPath = 'repos/octo/widget'
    const protPath = `${repoPath}/branches/main/protection`

    function run(args, input) {
      state.calls.push({ args, input })
      const key = args.join(' ')
      if (key === '--version') return state.version
      if (key === 'api user') return ok({ login: state.login })
      if (/^api repos\/[^/]+\/[^/]+$/i.test(key)) {
        if (key.toLowerCase() === `api ${repoPath}`) return ok(state.repo)
        return fail(404, 'Not Found')
      }
      if (key === `api ${protPath}`) {
        if (state.protectionError) return state.protectionError
        return state.protection ? ok(state.protection) : fail(404, 'Branch not protected')
      }
      if (key === `pr list --repo ${repoPath.slice(6)} --state all --limit 10 --json number,isDraft,state,headRefName,statusCheckRollup`) {
        return ok(state.prs)
      }
      if (key === `api ${repoPath}/git/trees/main?recursive=1`) {
        return ok({ tree: state.tree.map((path) => ({ path, type: 'blob' })), truncated: state.treeTruncated })
      }
      if (key === `api --paginate --slurp ${repoPath}/labels?per_page=100`) return ok([state.labels])
      if (key === `api -X PUT ${protPath} --input -`) {
        state.writes.push({ method: 'PUT', path: protPath, body: JSON.parse(input) })
        if (state.failPut) return state.failPut
        const b = JSON.parse(input)
        const on = (v) => ({ enabled: v })
        state.protection = {
          required_status_checks: {
            strict: b.required_status_checks.strict,
            contexts: b.required_status_checks.contexts,
            checks: b.required_status_checks.checks ?? b.required_status_checks.contexts.map((context) => ({ context, app_id: null })),
          },
          enforce_admins: on(b.enforce_admins),
          required_pull_request_reviews: { ...b.required_pull_request_reviews },
          allow_force_pushes: on(b.allow_force_pushes),
          allow_deletions: on(b.allow_deletions),
          required_linear_history: on(b.required_linear_history),
          required_conversation_resolution: on(b.required_conversation_resolution),
          block_creations: on(b.block_creations),
          lock_branch: on(b.lock_branch),
          allow_fork_syncing: on(b.allow_fork_syncing),
        }
        return ok(state.protection)
      }
      throw new Error(`unexpected gh call: ${key}`)
    }
    return { run, state }
  }

  const tokenOf = (text) => text.match(/^confirm token: ([0-9a-f]{12})$/m)?.[1]
  // A fully set up repo, as the fake reports it.
  const SET_UP_PROTECTION = {
    required_status_checks: { strict: false, contexts: ['Unit tests'], checks: [{ context: 'Unit tests', app_id: null }] },
    enforce_admins: { enabled: true },
    required_pull_request_reviews: { required_approving_review_count: 0 },
    allow_force_pushes: { enabled: false },
    allow_deletions: { enabled: false },
  }

  // Fully set up when the six labels exist: the review check is required with them.
  const REVIEWED_PROTECTION = {
    ...SET_UP_PROTECTION,
    required_status_checks: { strict: false, contexts: ['Unit tests', 'orchestrai/review'] },
  }

  describe('local Apply', () => {
    function fixture(over = {}) {
      const fake = makeFake({ protection: SET_UP_PROTECTION, ...over })
      const disk = { raw: '{"repos":["other/keep"]}' }
      const state = { stateDir: '/state', local: {
        read: () => disk.raw,
        write: (path, content) => { disk.raw = content },
      } }
      const invoke = (...args) => runApply(fake.run, ['widget', ...args], state)
      return { fake, disk, state, invoke }
    }

    test('both spellings preview the same local setup without writing', () => {
      for (const protection of [SET_UP_PROTECTION, null, REVIEWED_PROTECTION]) {
        const { invoke, disk, fake } = fixture({ protection })
        assert.deepEqual(invoke(), invoke('--local'))
        assert.ok(tokenOf(invoke().text))
        assert.deepEqual(JSON.parse(disk.raw).repos, ['other/keep'])
        assert.deepEqual(fake.state.writes, [])
      }
    })

    test('retired options are usage errors before any read or write', () => {
      for (const local of [[], ['--local']]) {
        for (const options of [['--test', 'test'], ['--install', 'install'], ['--install', 'install', '--test', 'test']]) {
          const { invoke, fake } = fixture()
          const result = invoke(...local, ...options)
          assert.equal(result.code, 2)
          assert.doesNotMatch(result.text, /confirm token|gh api/)
          assert.deepEqual(fake.state.calls, [])
        }
      }
    })

    test('keeps required apps, including multiple providers for one check', () => {
      const checks = [{ context: 'lint', app_id: 7 }, { context: 'lint', app_id: 8 }, { context: 'test', app_id: null }]
      const protection = { ...SET_UP_PROTECTION, required_status_checks: {
        strict: false, contexts: ['lint', 'test', 'orchestrai/review'], checks,
      } }
      const { invoke, fake, disk } = fixture({ protection })
      const token = tokenOf(invoke().text)
      assert.ok(token)
      checks[0].app_id = 9
      assert.equal(invoke('--confirm', token).code, 2)
      assert.deepEqual(fake.state.writes, [])
      assert.deepEqual(JSON.parse(disk.raw).repos, ['other/keep'])
      assert.equal(invoke('--confirm', tokenOf(invoke().text)).code, 0)
      assert.deepEqual(fake.state.writes[0].body.required_status_checks, {
        strict: false, contexts: [], checks: [checks[0], checks[1], { context: 'test', app_id: -1 }],
      })
    })

    test('a change to mark-only preview checks invalidates confirmation', () => {
      const { invoke, fake, disk } = fixture({ protection: structuredClone(SET_UP_PROTECTION) })
      const token = tokenOf(invoke().text)
      fake.state.protection.required_status_checks.contexts.push('lint')
      assert.equal(invoke('--confirm', token).code, 2)
      assert.deepEqual(JSON.parse(disk.raw).repos, ['other/keep'])
    })

    test('unknown archive state or a missing default branch cannot authorize setup', () => {
      for (const over of [{ repo: { archived: undefined } }, { protectionError: fail(404, 'Branch not found') }]) {
        assert.equal(tokenOf(fixture(over).invoke().text), undefined)
      }
    })

    test('a reread missing required CI cannot report success', () => {
      const { invoke, fake, state } = fixture({ protection: REVIEWED_PROTECTION })
      const token = tokenOf(invoke().text)
      const run = (args, input) => {
        const response = fake.run(args, input)
        if (input) fake.state.protection.required_status_checks = null
        return response
      }
      assert.equal(runApply(run, ['widget', '--confirm', token], state).code, 1)
    })

    test('incomplete protection cannot authorize a local mark or replacement PUT', () => {
      for (const change of [
        { required_status_checks: { strict: false, checks: [{ context: 'lint', app_id: '7' }] } },
        { required_status_checks: undefined },
        { required_status_checks: { strict: false, contexts: [' '] } },
        { required_signatures: {} }, { lock_branch: { enabled: 'true' } },
        { required_pull_request_reviews: { required_approving_review_count: 0, dismiss_stale_reviews: 'true' } },
        { allow_force_pushes: undefined }, { allow_deletions: {} },
        { required_pull_request_reviews: {} },
        { required_status_checks: { strict: false } },
        { required_status_checks: { strict: false, contexts: 'lint' } },
      ]) {
        const { invoke } = fixture({ protection: { ...SET_UP_PROTECTION, ...change } })
        const preview = invoke('--local')
        assert.notEqual(preview.code, 0, preview.text)
        assert.doesNotMatch(preview.text, /confirm token/)
      }
    })

    test('mark alone requires a fresh yes, keeps other names and rereads the result', () => {
      const { fake, disk, invoke } = fixture()
      const preview = invoke('--local')
      assert.match(preview.text, /mark .*machine/i)
      const token = tokenOf(preview.text)
      assert.ok(token)
      assert.equal(invoke('--local', '--confirm', 'bad').code, 2)
      assert.deepEqual(JSON.parse(disk.raw).repos, ['other/keep'])
      const result = invoke('--local', '--confirm', token)
      assert.equal(result.code, 0, result.text)
      assert.match(result.text, /set up\n  machine mark: present/)
      assert.deepEqual(JSON.parse(disk.raw).repos, ['octo/widget', 'other/keep'])
      assert.equal(invoke('--local', '--confirm', token).code, 2)
      assert.match(invoke().text, /nothing to change/)
      assert.deepEqual(fake.state.writes, [])
    })

    test('refuses orgs, CI flags and damaged state without a write', () => {
      const org = fixture({ repo: { owner: { type: 'Organization' } } })
      assert.equal(org.invoke('--local').code, 2)
      assert.deepEqual(JSON.parse(org.disk.raw).repos, ['other/keep'])
      const { invoke, disk, fake } = fixture()
      for (const flags of [['--local'], []]) {
        if (!flags.length) disk.raw = '{"repos":["octo/widget"]}'
        assert.equal(invoke(...flags, '--install', 'npm ci', '--test', 'npm test').code, 2)
      }
      for (const raw of ['{', '{"repos":["../bad","other/keep"]}']) {
        disk.raw = raw
        assert.notEqual(invoke('--local').code, 0)
        assert.equal(disk.raw, raw)
      }
      assert.deepEqual(fake.state.writes, [])
    })

    test('stops on mark failure and retries a failed protection PUT with plain Apply', () => {
      const { fake, state, disk, invoke } = fixture({ protection: REVIEWED_PROTECTION, failPut: fail(500, 'failed') })
      const token = tokenOf(invoke('--local').text)
      assert.ok(token)
      const write = state.local.write
      state.local.write = () => { throw new Error('disk full') }
      assert.equal(invoke('--local', '--confirm', token).code, 1)
      assert.deepEqual(JSON.parse(disk.raw).repos, ['other/keep'])
      assert.deepEqual(fake.state.writes, [])
      state.local.write = write
      const failed = invoke('--local', '--confirm', token)
      assert.equal(failed.code, 1)
      assert.match(failed.text, /mark remains/)
      fake.state.failPut = null
      assert.equal(invoke('--confirm', token).code, 2)
      assert.deepEqual(invoke(), invoke('--local'))
      const retry = tokenOf(invoke().text)
      assert.ok(retry)
      assert.equal(invoke('--confirm', retry).code, 0)
      assert.deepEqual(fake.state.writes.map(op => op.method), ['PUT', 'PUT'])
      assert.match(invoke().text, /nothing to change/)
    })
  })

  describe('refusals', () => {
    const refused = (name, make, argv, pattern) => {
      test(`refuses ${name} and writes nothing`, () => {
        const fake = make()
        const { code, text } = runApply(fake.run, argv, {local: {read: () => null}, stateDir: '/state'})
        assert.equal(code, 2)
        assert.match(text, pattern)
        assert.deepEqual(fake.state.writes, [])
        assert.equal(fake.state.calls.some((c) => !isReadOnly(c.args)), false)
      })
    }

    refused('no repo', makeFake, [], /usage/i)
    refused('two repos', makeFake, ['widget', 'other'], /usage|one repo/i)
    refused('a flag it does not know', makeFake, ['widget', '--force'], /usage|unknown/i)
    refused('--confirm without a token', makeFake, ['widget', '--confirm'], /usage|token/i)
    refused('a repeated --confirm', makeFake, ['widget', '--confirm', 'a', '--confirm', 'b'], /usage|token/i)
    refused('a name starting with a dash', makeFake, ['--web'], /usage|unknown|repo/i)
    refused('a name starting with a dot', makeFake, ['.hidden'], /repo name/i)
    refused('an owner/name part starting with a dash', makeFake, ['octo/--web'], /repo name/i)
    refused('a name with a space', makeFake, ['wid get'], /repo name/i)
    refused('a name with a slash too many', makeFake, ['octo/widget/extra'], /repo name/i)
    refused('an owner that is not the user', makeFake, ['some-org/x'], /not your own|owner/i)

    refused('an archived repo', () => makeFake({ repo: { archived: true } }), ['widget'], /archived/)
    refused('an organization owner', () => makeFake({ repo: { owner: { login: 'octo', type: 'Organization' } } }), ['widget'], /organization|not a user/i)
    refused(
      'a repo whose owner is another login',
      () => makeFake({ repo: { owner: { login: 'someone', type: 'User' } } }),
      ['widget'],
      /owner/i
    )
    refused(
      'a plan without branch protection',
      () => makeFake({ protectionError: fail(403, 'Upgrade to GitHub Pro or make this repository public to enable this feature.') }),
      ['widget'],
      /blocked|not available on the current plan/i
    )
    describe('signed commits and the protection PUT', () => {
      // The PUT replaces the whole rule and cannot carry required_signatures, so a
      // repo that requires signed commits is refused whenever the plan has a PUT.
      const signed = { ...REVIEWED_PROTECTION, required_signatures: { enabled: true } }
      const incomplete = { ...signed, enforce_admins: { enabled: false } }

      test('a PUT in the plan is refused in plan mode: no token, nothing written', () => {
        const fake = makeFake({ protection: incomplete, repo: { allow_auto_merge: true, allow_squash_merge: true } })
        const { code, text } = runApply(fake.run, ['widget'], {local: {read: () => null}, stateDir: '/state'})
        assert.equal(code, 2)
        assert.match(text, /requires signed commits/)
        assert.equal(tokenOf(text), undefined)
        assert.doesNotMatch(text, /confirm token/)
        assert.deepEqual(fake.state.writes, [])
        assert.equal(fake.state.calls.some((c) => !isReadOnly(c.args)), false)
      })

      test('a PUT in the plan is refused with any --confirm token, and nothing is written', () => {
        const fake = makeFake({ protection: incomplete, repo: { allow_auto_merge: true, allow_squash_merge: true } })
        const { code, text } = runApply(fake.run, ['widget', '--confirm', 'abcdefabcdef'], {local: {read: () => null}, stateDir: '/state'})
        assert.equal(code, 2)
        assert.match(text, /requires signed commits/)
        assert.deepEqual(fake.state.writes, [])
        assert.equal(fake.state.calls.some((c) => !isReadOnly(c.args)), false)
      })

    })

    test('an owner that is not the user reads only the user, not the repo', () => {
      const fake = makeFake()
      runApply(fake.run, ['some-org/x'])
      assert.deepEqual(
        fake.state.calls.map((c) => c.args.join(' ')),
        ['--version', 'api user']
      )
    })

    test('a usage error makes no call at all', () => {
      const fake = makeFake()
      runApply(fake.run, [])
      runApply(fake.run, ['a', 'b'])
      runApply(fake.run, ['.x'])
      assert.deepEqual(fake.state.calls, [])
    })

    test('a read error exits 1 and writes nothing', () => {
      const fake = makeFake({ protectionError: fail(500, 'Server Error') })
      const { code, text } = runApply(fake.run, ['widget'], {local: {read: () => null}, stateDir: '/state'})
      assert.equal(code, 1)
      assert.match(text, /Server Error/)
      assert.deepEqual(fake.state.writes, [])
    })

    test('a refusal with --confirm still writes nothing', () => {
      const fake = makeFake({ repo: { archived: true } })
      const { code } = runApply(fake.run, ['widget', '--confirm', 'abcdefabcdef'], {local: {read: () => null}, stateDir: '/state'})
      assert.equal(code, 2)
      assert.deepEqual(fake.state.writes, [])
    })
  })
})

// ---------------------------------------------------------------------------
// Config dirs (Check, issue #502)
// ---------------------------------------------------------------------------
// Every test runs on a fake in-memory `local` under a made-up home. None of
// them touches the real home folder, spawns gh or calls main.
describe('config dirs', () => {
  const HOME = '/home/tester'
  const PLUGIN = 'orchestrai@orchestrai'
  const REPO = 'acme/agent-kit'
  const NEWEST = 'a'.repeat(40)
  const OLDER = '1a2b3c4' + 'd'.repeat(33)

  // Files are a path -> text map; every ancestor of a file or listed dir is a dir.
  function fakeLocal({ files = {}, dirs = [], envDir = null, listError = null, readErrors = {} } = {}) {
    const dirSet = new Set()
    const addWithParents = (p) => {
      for (let d = p; d !== '/' && !dirSet.has(d); d = dirname(d)) dirSet.add(d)
    }
    dirs.forEach(addWithParents)
    Object.keys(files).forEach((f) => addWithParents(dirname(f)))
    return {
      home: HOME,
      envDir,
      names(path) {
        if (listError !== null && path === HOME) throw new Error(listError)
        const all = [...dirSet, ...Object.keys(files)]
        return all.filter((p) => dirname(p) === path).map((p) => basename(p))
      },
      isDir: (path) => dirSet.has(path),
      read(path) {
        if (path in readErrors) throw new Error(readErrors[path])
        return files[path] ?? null
      },
    }
  }

  const dirOf = (name) => `${HOME}/${name}`
  const marker = (dir) => `${dir}/projects`
  const installedPath = (dir) => `${dir}/plugins/installed_plugins.json`
  const marketsPath = (dir) => `${dir}/plugins/known_marketplaces.json`
  const settingsPath = (dir) => `${dir}/settings.json`
  const OFF = 'bypass default off (no settings.json)'
  const NOTE =
    "note: only each dir's settings.json is read; a launch flag, alias, --settings or managed settings can still start a session in bypass, and Check gives no warning for those"
  const userEntry = (sha) => ({ scope: 'user', installPath: '/made/up', version: 'x', gitCommitSha: sha })
  const installedJson = (entries) => JSON.stringify({ version: 2, plugins: { [PLUGIN]: entries } })
  const marketsJson = (extra = {}, source = { source: 'github', repo: REPO }) =>
    JSON.stringify({ orchestrai: { source, ...extra } })

  // One config dir: its marker plus the plugin files and settings.json that are given.
  const configDir = (name, { installed, markets, settings } = {}) => {
    const dir = dirOf(name)
    return {
      dirs: [marker(dir)],
      files: {
        ...(installed === undefined ? {} : { [installedPath(dir)]: installed }),
        ...(markets === undefined ? {} : { [marketsPath(dir)]: markets }),
        ...(settings === undefined ? {} : { [settingsPath(dir)]: settings }),
      },
    }
  }
  const merge = (...parts) => ({
    dirs: parts.flatMap((p) => p.dirs ?? []),
    files: Object.assign({}, ...parts.map((p) => p.files ?? {})),
  })

  const ok = (stdout) => ({ code: 0, stdout: JSON.stringify(stdout), stderr: '' })
  const notFound = { code: 1, stdout: JSON.stringify({ message: 'Not Found', status: '404' }), stderr: 'gh: Not Found (HTTP 404)' }
  const runner = (calls, answer = ok({ sha: NEWEST })) => (args) => {
    calls.push(args)
    return answer
  }

  const lineOf = (text, display) => text.split('\n').find((l) => l.startsWith(`${display}:`))

  describe('findConfigDirs', () => {
    test('keeps ~/.claude and ~/.claude-<x> dirs that have a projects folder, sorted by path', () => {
      const local = fakeLocal({ dirs: [marker(dirOf('.claude-zeta')), marker(dirOf('.claude')), marker(dirOf('.claude-alpha'))] })
      const found = findConfigDirs(local)
      assert.deepEqual(found.dirs.map((d) => d.path), [dirOf('.claude'), dirOf('.claude-alpha'), dirOf('.claude-zeta')])
      assert.equal(found.error, null)
    })

    test('skips a dir with no projects folder, a .claudex dir, a .claude.json file and other dot dirs', () => {
      const local = fakeLocal({
        dirs: [marker(dirOf('.claude-alpha')), dirOf('.claude-noprojects'), marker(dirOf('.claudex')), marker(dirOf('.config'))],
        files: { [dirOf('.claude.json')]: '{}', [dirOf('.claude-file')]: 'x' },
      })
      assert.deepEqual(findConfigDirs(local).dirs.map((d) => d.path), [dirOf('.claude-alpha')])
    })

    test('counts the CLAUDE_CONFIG_DIR dir even outside home and with no projects folder', () => {
      const local = fakeLocal({ dirs: [marker(dirOf('.claude-alpha')), '/srv/elsewhere'], envDir: '/srv/elsewhere' })
      const found = findConfigDirs(local)
      assert.deepEqual(found.dirs.map((d) => [d.path, d.fromEnv]), [
        [dirOf('.claude-alpha'), false],
        ['/srv/elsewhere', true],
      ])
    })

    test('lists a dir once when CLAUDE_CONFIG_DIR names a home dir, with or without a trailing slash', () => {
      for (const envDir of [dirOf('.claude-alpha'), `${dirOf('.claude-alpha')}/`]) {
        const local = fakeLocal({ dirs: [marker(dirOf('.claude-alpha'))], envDir })
        assert.deepEqual(findConfigDirs(local).dirs.map((d) => d.path), [dirOf('.claude-alpha')])
      }
    })

    test('a failure listing home sets error, does not throw, and still returns the env dir', () => {
      const local = fakeLocal({ dirs: ['/srv/elsewhere'], envDir: '/srv/elsewhere', listError: 'EACCES: denied' })
      const found = findConfigDirs(local)
      assert.equal(found.error, 'EACCES: denied')
      assert.deepEqual(found.dirs.map((d) => d.path), ['/srv/elsewhere'])
    })
  })

  describe('collectConfigDirs and renderConfigDirs', () => {
    const report = (local, calls = [], answer) => {
      const result = collectConfigDirs(runner(calls, answer), local)
      return { result, text: renderConfigDirs(result) }
    }

    test('prints the summary, one line per dir with the four facts in fixed order, and the note once', () => {
      const parts = merge(
        configDir('.claude'),
        configDir('.claude-alpha', { installed: installedJson([userEntry(NEWEST)]), markets: marketsJson({ autoUpdate: true }) }),
        configDir('.claude-beta', { installed: installedJson([userEntry(OLDER)]), markets: marketsJson() }),
        configDir('.claude-delta', { installed: installedJson([{ scope: 'user' }]), markets: marketsJson({ autoUpdate: false }) }),
        configDir('.claude-gamma', { installed: installedJson([userEntry(NEWEST)]), markets: '{ not json' })
      )
      const { result, text } = report(fakeLocal(parts))
      const lines = text.split('\n')
      assert.equal(lines[0], 'config dirs: 5 (3 with the plugin, 1 auto update on, 1 at the newest commit, 1 could not read)')
      assert.equal(lines[1], `~/.claude: plugin not installed, auto update not recorded, ${OFF}, no installed copy`)
      assert.equal(lines[2], `~/.claude-alpha: plugin installed, auto update on, ${OFF}, at the newest commit`)
      assert.equal(
        lines[3],
        `~/.claude-beta: plugin installed, auto update not recorded, ${OFF}, not at the newest commit (installed 1a2b3c4, newest aaaaaaa)`
      )
      assert.equal(lines[4], `~/.claude-delta: plugin installed, auto update off, ${OFF}, commit not recorded`)
      assert.match(lines[5], /^~\/\.claude-gamma: could not read: known_marketplaces\.json: /)
      assert.equal(lines[6], NOTE)
      assert.equal(lines.length, 8)
      assert.equal(lines[7], '')
      assert.equal(result.failed, true)
    })

    test('a tidy report is not failed', () => {
      const parts = configDir('.claude-alpha', { installed: installedJson([userEntry(NEWEST)]), markets: marketsJson({ autoUpdate: true }) })
      assert.equal(report(fakeLocal(parts)).result.failed, false)
    })

    test('with no config dir it prints a zero summary and is not failed', () => {
      const { result, text } = report(fakeLocal())
      assert.equal(text, 'config dirs: 0 (0 with the plugin, 0 auto update on, 0 at the newest commit, 0 could not read)\n')
      assert.equal(result.failed, false)
    })

    test('shows a path outside home in full', () => {
      const local = fakeLocal({ dirs: ['/srv/elsewhere'], envDir: '/srv/elsewhere' })
      assert.match(report(local).text, /^\/srv\/elsewhere: plugin not installed, auto update not recorded, bypass default off \(no settings\.json\), no installed copy$/m)
    })

    test('when home cannot be listed it prints one line saying so and marks failed', () => {
      const { result, text } = report(fakeLocal({ listError: 'EACCES: denied' }))
      assert.equal(text, 'config dirs: could not list the home folder: EACCES: denied\n')
      assert.equal(result.failed, true)
    })

    test('when home cannot be listed the env dir is still reported after that line', () => {
      const local = fakeLocal({ dirs: ['/srv/elsewhere'], envDir: '/srv/elsewhere', listError: 'EACCES: denied' })
      const lines = report(local).text.split('\n')
      assert.equal(lines[0], 'config dirs: could not list the home folder: EACCES: denied')
      assert.match(lines[1], /^\/srv\/elsewhere: plugin not installed/)
    })

    describe('auto update', () => {
      const cases = [
        ['on when autoUpdate is true', marketsJson({ autoUpdate: true }), 'auto update on'],
        ['off when autoUpdate is false', marketsJson({ autoUpdate: false }), 'auto update off'],
        ['not recorded when the field is missing', marketsJson(), 'auto update not recorded'],
        ['not recorded when the value is not a boolean', marketsJson({ autoUpdate: 'true' }), 'auto update not recorded'],
        ['not recorded when the marketplace entry is missing', JSON.stringify({ other: { autoUpdate: true } }), 'auto update not recorded'],
        ['not recorded when the marketplaces file is missing', undefined, 'auto update not recorded'],
      ]
      for (const [name, markets, expected] of cases) {
        test(name, () => {
          const parts = configDir('.claude-alpha', { installed: installedJson([userEntry(NEWEST)]), markets })
          assert.ok(lineOf(report(fakeLocal(parts)).text, '~/.claude-alpha').includes(`, ${expected},`))
        })
      }
    })

    describe('plugin installed', () => {
      const cases = [
        ['a user entry counts as installed', installedJson([userEntry(NEWEST)]), 'plugin installed'],
        ['a user entry among project entries counts as installed', installedJson([{ scope: 'project', projectPath: '/p' }, userEntry(NEWEST)]), 'plugin installed'],
        ['a project-only entry does not count', installedJson([{ scope: 'project', projectPath: '/p', gitCommitSha: NEWEST }]), 'plugin not installed'],
        ['a missing plugin key does not count', JSON.stringify({ version: 2, plugins: { 'other@other': [userEntry(NEWEST)] } }), 'plugin not installed'],
        ['a missing installed_plugins.json does not count', undefined, 'plugin not installed'],
      ]
      for (const [name, installed, expected] of cases) {
        test(name, () => {
          const parts = configDir('.claude-alpha', { installed, markets: marketsJson() })
          assert.ok(lineOf(report(fakeLocal(parts)).text, '~/.claude-alpha').startsWith(`~/.claude-alpha: ${expected},`))
        })
      }

      test('a missing installed_plugins.json and no marketplaces file is not a failure', () => {
        const { result, text } = report(fakeLocal(configDir('.claude-alpha')))
        assert.ok(text.includes(`~/.claude-alpha: plugin not installed, auto update not recorded, ${OFF}, no installed copy`))
        assert.equal(result.failed, false)
      })
    })

    describe('installed commit', () => {
      const bad = [
        ['missing', { scope: 'user' }],
        ['not a string', { scope: 'user', gitCommitSha: 12 }],
        ['too short', { scope: 'user', gitCommitSha: 'abc123' }],
        ['upper case', { scope: 'user', gitCommitSha: 'A'.repeat(40) }],
      ]
      for (const [name, entry] of bad) {
        test(`${name}: reads "commit not recorded" and makes no call`, () => {
          const calls = []
          const parts = configDir('.claude-alpha', { installed: installedJson([entry]), markets: marketsJson() })
          const { result, text } = report(fakeLocal(parts), calls)
          assert.ok(text.includes('plugin installed, auto update not recorded, bypass default off (no settings.json), commit not recorded'))
          assert.deepEqual(calls, [])
          assert.equal(result.failed, false)
        })
      }
    })

    describe('could not read', () => {
      const next = configDir('.claude-next', { installed: installedJson([userEntry(NEWEST)]), markets: marketsJson({ autoUpdate: true }) })
      const unreadable = (installed, markets, readErrors) =>
        report(fakeLocal({ ...merge(configDir('.claude-bad', { installed, markets }), next), readErrors }))

      const shapes = [
        ['installed_plugins.json is an array', JSON.stringify([]), undefined, 'installed_plugins.json: unexpected shape'],
        ['installed_plugins.json is null', 'null', undefined, 'installed_plugins.json: unexpected shape'],
        ['plugins is not an object', JSON.stringify({ plugins: [] }), undefined, 'installed_plugins.json: unexpected shape'],
        ['the plugin value is not an array', JSON.stringify({ plugins: { [PLUGIN]: {} } }), undefined, 'installed_plugins.json: unexpected shape'],
        ['the plugin value holds a non-object', JSON.stringify({ plugins: { [PLUGIN]: ['x'] } }), undefined, 'installed_plugins.json: unexpected shape'],
        ['known_marketplaces.json is an array', undefined, JSON.stringify([]), 'known_marketplaces.json: unexpected shape'],
      ]
      for (const [name, installed, markets, message] of shapes) {
        test(`${name}`, () => {
          const { result, text } = unreadable(installed, markets)
          assert.equal(lineOf(text, '~/.claude-bad'), `~/.claude-bad: could not read: ${message}`)
          assert.ok(lineOf(text, '~/.claude-next').includes('plugin installed, auto update on'))
          assert.ok(text.startsWith('config dirs: 2 (1 with the plugin, 1 auto update on, 1 at the newest commit, 1 could not read)'))
          assert.equal(result.failed, true)
        })
      }

      test('bad JSON in installed_plugins.json names that file', () => {
        const { result, text } = unreadable('{ not json', undefined)
        assert.match(lineOf(text, '~/.claude-bad'), /^~\/\.claude-bad: could not read: installed_plugins\.json: .+/)
        assert.equal(result.failed, true)
      })

      test('bad JSON in known_marketplaces.json names that file', () => {
        const { text } = unreadable(undefined, '{ not json')
        assert.match(lineOf(text, '~/.claude-bad'), /^~\/\.claude-bad: could not read: known_marketplaces\.json: .+/)
      })

      test('a read error other than a missing file is could not read, with its message on one line', () => {
        const readErrors = { [installedPath(dirOf('.claude-bad'))]: 'EACCES: denied\nsecond line' }
        const { result, text } = unreadable('{}', undefined, readErrors)
        assert.equal(lineOf(text, '~/.claude-bad'), '~/.claude-bad: could not read: installed_plugins.json: EACCES: denied second line')
        assert.ok(lineOf(text, '~/.claude-next'))
        assert.equal(result.failed, true)
      })

      test('a CLAUDE_CONFIG_DIR that is not a directory is could not read, and the other dirs are still reported', () => {
        const { result, text } = report(fakeLocal({ ...next, envDir: '/srv/missing' }))
        assert.equal(lineOf(text, '/srv/missing'), '/srv/missing: could not read: not a directory')
        assert.ok(lineOf(text, '~/.claude-next'))
        assert.equal(result.failed, true)
      })
    })

    describe('newest commit', () => {
      const three = merge(
        ...['.claude-a', '.claude-b', '.claude-c'].map((n) =>
          configDir(n, { installed: installedJson([userEntry(OLDER)]), markets: marketsJson() })
        )
      )

      test('makes one read-only call for three dirs on the same repo', () => {
        const calls = []
        report(fakeLocal(three), calls)
        assert.deepEqual(calls, [['api', `repos/${REPO}/commits/HEAD`]])
        assert.equal(isReadOnly(calls[0]), true)
      })

      test('makes one call per repo when dirs record different repos', () => {
        const other = configDir('.claude-d', {
          installed: installedJson([userEntry(OLDER)]),
          markets: marketsJson({}, { source: 'github', repo: 'acme/other-kit' }),
        })
        const calls = []
        report(fakeLocal(merge(three, other)), calls)
        assert.deepEqual(calls.map((c) => c[1]).sort(), [`repos/${REPO}/commits/HEAD`, 'repos/acme/other-kit/commits/HEAD'])
      })

      test('makes no call when no dir has the plugin with a recorded commit', () => {
        const calls = []
        const parts = merge(configDir('.claude-a'), configDir('.claude-b', { installed: installedJson([{ scope: 'user' }]), markets: marketsJson() }))
        report(fakeLocal(parts), calls)
        assert.deepEqual(calls, [])
      })

      test('a failed read prints the unknown text, keeps the first two facts and marks failed', () => {
        const parts = configDir('.claude-a', { installed: installedJson([userEntry(OLDER)]), markets: marketsJson({ autoUpdate: true }) })
        const { result, text } = report(fakeLocal(parts), [], notFound)
        assert.equal(
          lineOf(text, '~/.claude-a'),
          `~/.claude-a: plugin installed, auto update on, ${OFF}, newest commit unknown (could not read: Not Found)`
        )
        assert.equal(result.failed, true)
      })

      test('a runner that throws is a failed read, not a crash', () => {
        const parts = configDir('.claude-a', { installed: installedJson([userEntry(OLDER)]), markets: marketsJson() })
        const result = collectConfigDirs(() => {
          throw new Error('could not run gh: not found')
        }, fakeLocal(parts))
        assert.ok(renderConfigDirs(result).includes('newest commit unknown (could not read: could not run gh: not found)'))
        assert.equal(result.failed, true)
      })

      test('an answer with no 40-hex sha is a failed read', () => {
        const parts = configDir('.claude-a', { installed: installedJson([userEntry(OLDER)]), markets: marketsJson() })
        const { result, text } = report(fakeLocal(parts), [], ok({ sha: 'nope' }))
        assert.match(lineOf(text, '~/.claude-a'), /newest commit unknown \(could not read: .+\)$/)
        assert.equal(result.failed, true)
      })

      const sources = [
        ['a non-github source', { source: 'git', url: 'https://example.invalid/x.git' }],
        ['a repo with three parts', { source: 'github', repo: 'acme/agent-kit/extra' }],
        ['a repo with a leading dot part', { source: 'github', repo: 'acme/.hidden' }],
        ['a repo with a leading dash part', { source: 'github', repo: '-acme/agent-kit' }],
        ['a repo that is not a string', { source: 'github', repo: 7 }],
        ['a null source', null],
      ]
      for (const [name, source] of sources) {
        test(`${name} makes no call, reads "no GitHub source recorded" and is not failed`, () => {
          const calls = []
          const parts = configDir('.claude-a', { installed: installedJson([userEntry(OLDER)]), markets: marketsJson({}, source) })
          const { result, text } = report(fakeLocal(parts), calls)
          assert.ok(text.includes('plugin installed, auto update not recorded, bypass default off (no settings.json), newest commit unknown (no GitHub source recorded)'))
          assert.deepEqual(calls, [])
          assert.equal(result.failed, false)
        })
      }

      test('a missing marketplace entry reads "no GitHub source recorded" with no call', () => {
        const calls = []
        const parts = configDir('.claude-a', { installed: installedJson([userEntry(OLDER)]), markets: JSON.stringify({}) })
        const { text } = report(fakeLocal(parts), calls)
        assert.ok(text.includes('newest commit unknown (no GitHub source recorded)'))
        assert.deepEqual(calls, [])
      })
    })
  })

  // Bypass default per config dir (issue #542).
  describe('bypass default', () => {
    const report = (local, calls = [], answer) => {
      const result = collectConfigDirs(runner(calls, answer), local)
      return { result, text: renderConfigDirs(result) }
    }
    const current = { installed: installedJson([userEntry(NEWEST)]), markets: marketsJson({ autoUpdate: true }) }
    const mode = (defaultMode) => JSON.stringify({ permissions: { defaultMode } })
    const BYPASS = mode('bypassPermissions')
    const SWITCHED_OFF = JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' }, enabledPlugins: { [PLUGIN]: false } })
    const WARN_NOT_INSTALLED =
      '  warning: bypass default on and plugin not installed: the guard would not load here (only the orchestrai@orchestrai copy is read)'
    const WARN_SWITCHED_OFF =
      '  warning: bypass default on and plugin switched off in settings.json: the guard would not load here (only the orchestrai@orchestrai copy is read)'
    const line = (text, name = '.claude-alpha') => lineOf(text, `~/${name}`)
    const lineAfter = (text, name = '.claude-alpha') => {
      const lines = text.split('\n')
      return lines[lines.indexOf(line(text, name)) + 1]
    }

    describe('the fact on the dir line', () => {
      const unexpected = 'bypass default unknown (could not read settings.json: unexpected shape)'
      const notJson = 'bypass default unknown (could not read settings.json: not valid JSON)'
      const cases = [
        ['no settings.json', undefined, 'bypass default off (no settings.json)', false],
        ['an empty object', '{}', 'bypass default off', false],
        ['permissions with no defaultMode', JSON.stringify({ permissions: {} }), 'bypass default off', false],
        ['defaultMode bypassPermissions', BYPASS, 'bypass default on', false],
        ['another plain mode name is named', mode('auto'), 'bypass default off (default mode auto)', false],
        ['only the exact spelling counts as bypass', mode('BypassPermissions'), 'bypass default off (default mode BypassPermissions)', false],
        ['a name of 32 letters is named', mode('a'.repeat(32)), `bypass default off (default mode ${'a'.repeat(32)})`, false],
        ['invalid JSON prints a fixed text', '{ not json', notJson, true],
        ['an empty file is invalid JSON', '', notJson, true],
        ['a top level array', '[]', unexpected, true],
        ['a top level null', 'null', unexpected, true],
        ['a top level string', '"bypassPermissions"', unexpected, true],
        ['permissions is an array', JSON.stringify({ permissions: [] }), unexpected, true],
        ['permissions is null', JSON.stringify({ permissions: null }), unexpected, true],
        ['defaultMode is a number', mode(5), unexpected, true],
        ['defaultMode is null', mode(null), unexpected, true],
        ['defaultMode is empty', mode(''), unexpected, true],
        ['defaultMode has a space', mode('bypass permissions'), unexpected, true],
        ['defaultMode has a digit or dash', mode('mode-2'), unexpected, true],
        ['defaultMode is 33 letters', mode('a'.repeat(33)), unexpected, true],
      ]
      for (const [name, settings, fact, failed] of cases) {
        test(`${name}: "${fact}", ${failed ? 'exit 1' : 'exit 0'}`, () => {
          const { result, text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings })))
          assert.equal(line(text), `~/.claude-alpha: plugin installed, auto update on, ${fact}, at the newest commit`)
          assert.equal(result.failed, failed)
        })
      }

      test('a read error other than a missing file is unknown, with its message on one line, and exit 1', () => {
        const parts = configDir('.claude-alpha', current)
        const readErrors = { [settingsPath(dirOf('.claude-alpha'))]: 'EACCES: denied\nsecond line' }
        const { result, text } = report(fakeLocal({ ...parts, readErrors }))
        assert.equal(
          line(text),
          '~/.claude-alpha: plugin installed, auto update on, bypass default unknown (could not read settings.json: EACCES: denied second line), at the newest commit'
        )
        assert.equal(result.failed, true)
      })

      test('an unknown fact keeps the plugin facts and does not change the could-not-read count', () => {
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings: '{ not json' })))
        assert.equal(text.split('\n')[0], 'config dirs: 1 (1 with the plugin, 1 auto update on, 1 at the newest commit, 0 could not read)')
      })

      test('one unknown dir does not stop the next one', () => {
        const parts = merge(
          configDir('.claude-alpha', { ...current, settings: '{ not json' }),
          configDir('.claude-beta', { ...current, settings: BYPASS })
        )
        const { result, text } = report(fakeLocal(parts))
        assert.ok(line(text, '.claude-alpha').includes('bypass default unknown'))
        assert.ok(line(text, '.claude-beta').includes('bypass default on'))
        assert.equal(result.failed, true)
      })

      test('settings.json is read once per dir, and no other path outside plugins/', () => {
        const parts = merge(configDir('.claude-alpha', { ...current, settings: BYPASS }), configDir('.claude-beta', current))
        const local = fakeLocal(parts)
        const reads = []
        const spy = { ...local, read: (path) => (reads.push(path), local.read(path)) }
        report(spy)
        const outside = reads.filter((p) => !p.includes('/plugins/')).sort()
        assert.deepEqual(outside, [settingsPath(dirOf('.claude-alpha')), settingsPath(dirOf('.claude-beta'))])
      })
    })

    describe('no part of settings.json beyond the mode name reaches the output', () => {
      const SECRET = 'sk-invented-0123456789'
      const leaks = (text) => /sk-invented|TOKEN|apiKeyHelper|env/.test(text)

      test('broken JSON that holds a secret-like value prints the fixed text only', () => {
        const broken = `{"env":{"TOKEN":"${SECRET}"},"apiKeyHelper":"${SECRET}","permissions":{"defaultMode":"bypassPermissions"`
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings: broken })))
        assert.ok(text.includes('bypass default unknown (could not read settings.json: not valid JSON)'))
        assert.equal(leaks(text), false)
      })

      test('valid JSON with a secret in env and apiKeyHelper prints nothing of it', () => {
        const settings = JSON.stringify({ env: { TOKEN: SECRET }, apiKeyHelper: SECRET, permissions: { defaultMode: 'bypassPermissions' } })
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings })))
        assert.equal(leaks(text), false)
        assert.ok(text.includes('bypass default on'))
      })

      test('a secret-like value in defaultMode is not printed, it is an unexpected shape', () => {
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings: mode(SECRET) })))
        assert.ok(text.includes('could not read settings.json: unexpected shape'))
        assert.equal(leaks(text), false)
      })

      test('a secret-like value in enabledPlugins prints nothing of it', () => {
        const settings = JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' }, enabledPlugins: { [PLUGIN]: SECRET } })
        const { text } = report(fakeLocal(configDir('.claude-alpha', { installed: current.installed, settings })))
        assert.equal(leaks(text), false)
      })
    })

    describe('the warning', () => {
      test('bypass on and plugin not installed: a warning directly under the dir line, exit 0', () => {
        const { result, text } = report(fakeLocal(configDir('.claude-beta', { settings: BYPASS })))
        assert.equal(
          line(text, '.claude-beta'),
          '~/.claude-beta: plugin not installed, auto update not recorded, bypass default on, no installed copy'
        )
        assert.equal(lineAfter(text, '.claude-beta'), WARN_NOT_INSTALLED)
        assert.equal(result.failed, false)
      })

      test('bypass on and a project-only entry: the plugin is not installed, so it warns', () => {
        const installed = installedJson([{ scope: 'project', projectPath: '/p', gitCommitSha: NEWEST }])
        const { text } = report(fakeLocal(configDir('.claude-beta', { installed, settings: BYPASS })))
        assert.equal(lineAfter(text, '.claude-beta'), WARN_NOT_INSTALLED)
      })

      test('bypass on and the plugin switched off by an explicit false: a switched-off warning, exit 0', () => {
        const { result, text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings: SWITCHED_OFF })))
        assert.equal(lineAfter(text), WARN_SWITCHED_OFF)
        assert.equal(result.failed, false)
      })

      test('bypass on, plugin not installed and enabledPlugins false: the not-installed text', () => {
        const { text } = report(fakeLocal(configDir('.claude-alpha', { settings: SWITCHED_OFF })))
        assert.equal(lineAfter(text), WARN_NOT_INSTALLED)
      })

      test('bypass on with the plugin current: no warning', () => {
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings: BYPASS })))
        assert.ok(!text.includes('  warning:'))
      })

      test('bypass on with a stale plugin: no warning', () => {
        const installed = installedJson([userEntry(OLDER)])
        const { text } = report(fakeLocal(configDir('.claude-alpha', { installed, markets: marketsJson(), settings: BYPASS })))
        assert.ok(line(text).includes('not at the newest commit'))
        assert.ok(!text.includes('  warning:'))
      })

      test('bypass off and no plugin: no warning', () => {
        for (const settings of [undefined, '{}', mode('auto')]) {
          const { text } = report(fakeLocal(configDir('.claude-alpha', { settings })))
          assert.ok(!text.includes('  warning:'), String(settings))
        }
      })

      test('an unknown bypass fact and no plugin: no warning, exit 1', () => {
        const { result, text } = report(fakeLocal(configDir('.claude-alpha', { settings: '{ not json' })))
        assert.ok(!text.includes('  warning:'))
        assert.equal(result.failed, true)
      })

      test('bypass on but the plugin files cannot be read: one could-not-read line, no bypass fact, no warning', () => {
        const { result, text } = report(fakeLocal(configDir('.claude-alpha', { installed: '{ not json', settings: BYPASS })))
        assert.match(line(text), /^~\/\.claude-alpha: could not read: installed_plugins\.json: /)
        assert.ok(!text.includes('bypass default'))
        assert.ok(!text.includes('  warning:'))
        assert.equal(result.failed, true)
      })

      test('only the synced copy switched off: that is not the orchestrai@orchestrai key, so no warning', () => {
        const settings = JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' }, enabledPlugins: { 'orchestrai@synced': false } })
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings })))
        assert.ok(!text.includes('  warning:'))
      })

      test('a missing or malformed enabledPlugins is "not switched off"', () => {
        const values = [undefined, null, [], 'false', { [PLUGIN]: 'false' }, { [PLUGIN]: 0 }, { [PLUGIN]: true }, { [PLUGIN]: null }]
        for (const enabledPlugins of values) {
          const settings = JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' }, enabledPlugins })
          const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings })))
          assert.ok(!text.includes('  warning:'), JSON.stringify(enabledPlugins))
        }
      })

      test('a switched-off plugin with bypass off: no warning', () => {
        const settings = JSON.stringify({ permissions: { defaultMode: 'auto' }, enabledPlugins: { [PLUGIN]: false } })
        const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings })))
        assert.ok(!text.includes('  warning:'))
      })

      test('a warning sits under its own dir and only that dir gets one', () => {
        const parts = merge(configDir('.claude-a', { settings: BYPASS }), configDir('.claude-b', { settings: '{}' }))
        const lines = report(fakeLocal(parts)).text.split('\n')
        assert.equal(lines.filter((l) => l.startsWith('  warning:')).length, 1)
        assert.ok(lines[1].startsWith('~/.claude-a:'))
        assert.equal(lines[2], WARN_NOT_INSTALLED)
        assert.ok(lines[3].startsWith('~/.claude-b:'))
      })
    })

    describe('the note line', () => {
      test('it is printed once, after the last dir line', () => {
        const parts = merge(configDir('.claude-a'), configDir('.claude-b', { settings: BYPASS }), configDir('.claude-c', current))
        const lines = report(fakeLocal(parts)).text.split('\n')
        assert.equal(lines.filter((l) => l === NOTE).length, 1)
        assert.equal(lines[lines.length - 2], NOTE)
        assert.equal(lines[lines.length - 1], '')
      })

      test('it is not printed when no dir was read', () => {
        assert.ok(!report(fakeLocal()).text.includes('note:'))
        const bad = report(fakeLocal(configDir('.claude-a', { installed: '{ not json' }))).text
        assert.ok(!bad.includes('note:'))
      })

      test('it is printed when only the CLAUDE_CONFIG_DIR dir was read and home could not be listed', () => {
        const local = fakeLocal({ dirs: ['/srv/elsewhere'], envDir: '/srv/elsewhere', listError: 'EACCES: denied' })
        const lines = report(local).text.split('\n')
        assert.equal(lines[lines.length - 2], NOTE)
      })

      test('it is printed when one dir was read and another could not be', () => {
        const parts = merge(configDir('.claude-a', { installed: '{ not json' }), configDir('.claude-b'))
        assert.ok(report(fakeLocal(parts)).text.includes(NOTE))
      })
    })

    describe('the runbook step 7 phrases stay true', () => {
      test('a current dir line ends in "at the newest commit", with bypass on or off', () => {
        for (const settings of [BYPASS, '{}', undefined, mode('auto')]) {
          const { text } = report(fakeLocal(configDir('.claude-alpha', { ...current, settings })))
          assert.ok(line(text).endsWith('at the newest commit'), String(settings))
          assert.ok(!line(text).includes('not at the newest commit'))
        }
      })

      test('a stale dir line contains "not at the newest commit"', () => {
        const parts = configDir('.claude-alpha', { installed: installedJson([userEntry(OLDER)]), markets: marketsJson(), settings: BYPASS })
        assert.ok(line(report(fakeLocal(parts)).text).includes('not at the newest commit'))
      })
    })

    describe('a full example with three invented dirs', () => {
      test('alpha has bypass and the plugin, beta has bypass and no plugin, gamma has neither; exit 0', () => {
        const parts = merge(
          configDir('.claude-alpha', { ...current, settings: BYPASS }),
          configDir('.claude-beta', { settings: BYPASS }),
          configDir('.claude-gamma', { settings: '{}' })
        )
        const { result, text } = report(fakeLocal(parts))
        assert.equal(
          text,
          [
            'config dirs: 3 (1 with the plugin, 1 auto update on, 1 at the newest commit, 0 could not read)',
            '~/.claude-alpha: plugin installed, auto update on, bypass default on, at the newest commit',
            '~/.claude-beta: plugin not installed, auto update not recorded, bypass default on, no installed copy',
            WARN_NOT_INSTALLED,
            '~/.claude-gamma: plugin not installed, auto update not recorded, bypass default off, no installed copy',
            NOTE,
            '',
          ].join('\n')
        )
        assert.equal(result.failed, false)
      })
    })
  })

  // Round 1 findings from the tester (issue #502, PR #511).
  describe('hardening', () => {
    // The shared fake plus the extra behaviors the real disk has: `isDir`
    // throws for errors other than "does not exist", and `real` resolves
    // links. Both are opt-in so the earlier tests stay as they are.
    const withDisk = (base, { isDirErrors = {}, links = {}, realErrors = [] } = {}) => ({
      ...base,
      isDir(path) {
        if (path in isDirErrors) throw new Error(isDirErrors[path])
        return base.isDir(path)
      },
      real(path) {
        if (realErrors.includes(path)) throw new Error('ELOOP: cannot resolve')
        return links[path] ?? path
      },
    })
    const report = (local) => {
      const result = collectConfigDirs(runner([]), local)
      return { result, text: renderConfigDirs(result) }
    }

    // The whole class the script's one-line collapse covers: C0, DEL, C1, U+2028, U+2029.
    const controlChars = [
      ...Array.from({ length: 0x20 }, (_, i) => String.fromCharCode(i)),
      ...Array.from({ length: 0x21 }, (_, i) => String.fromCharCode(0x7f + i)),
      ' ',
      ' ',
    ]

    describe('finding 1: one line per dir', () => {
      test('a control character in a dir name never reaches the output, and the dir stays one line', () => {
        for (const c of controlChars) {
          const name = `.claude-x${c}y`
          const text = report(fakeLocal({ dirs: [marker(dirOf(name))] })).text
          const code = c.codePointAt(0).toString(16)
          assert.ok(!text.replaceAll('\n', '').includes(c), `U+${code} reached the output`)
          assert.deepEqual(
            text.split('\n').slice(1),
            [`~/.claude-x y: plugin not installed, auto update not recorded, ${OFF}, no installed copy`, NOTE, ''],
            `U+${code} broke the dir line`
          )
        }
      })

      test('a control character in CLAUDE_CONFIG_DIR never reaches the output, and the dir stays one line', () => {
        for (const c of controlChars) {
          const envDir = `/srv/e${c}lsewhere`
          const text = report(fakeLocal({ dirs: [envDir], envDir })).text
          const code = c.codePointAt(0).toString(16)
          assert.ok(!text.replaceAll('\n', '').includes(c), `U+${code} reached the output`)
          assert.deepEqual(
            text.split('\n').slice(1),
            [`/srv/e lsewhere: plugin not installed, auto update not recorded, ${OFF}, no installed copy`, NOTE, ''],
            `U+${code} broke the dir line`
          )
        }
      })

      test('a could-not-read line with a control character in the dir name is also one line', () => {
        const name = '.claude-x\nFAKE: plugin installed'
        const parts = configDir(name, { installed: '{ not json' })
        const lines = report(fakeLocal(parts)).text.split('\n')
        assert.equal(lines.length, 3)
        assert.match(lines[1], /^~\/\.claude-x FAKE: plugin installed: could not read: installed_plugins\.json: /)
      })

      test('a control character in the message of a disk error is collapsed', () => {
        const badMarker = marker(dirOf('.claude-b'))
        const local = withDisk(fakeLocal({ dirs: [badMarker] }), {
          isDirErrors: { [badMarker]: 'EACCES: denied\u001b[31m\nFAKE' },
        })
        const text = report(local).text
        assert.ok(!text.includes('\u001b'))
        assert.equal(text.split('\n').length, 3)
      })
    })

    describe('finding 2: "is not there" versus "cannot be looked at"', () => {
      const badMarker = marker(dirOf('.claude-b'))

      test('a candidate whose projects folder cannot be looked at is a could-not-read line, counted, and failed', () => {
        const tidy = { installed: installedJson([userEntry(NEWEST)]), markets: marketsJson({ autoUpdate: true }) }
        const local = withDisk(fakeLocal(merge(configDir('.claude-a', tidy), { dirs: [badMarker] })), {
          isDirErrors: { [badMarker]: 'EACCES: permission denied' },
        })
        const { result, text } = report(local)
        const lines = text.split('\n')
        assert.equal(lines[0], 'config dirs: 2 (1 with the plugin, 1 auto update on, 1 at the newest commit, 1 could not read)')
        assert.equal(lineOf(text, '~/.claude-b'), '~/.claude-b: could not read: EACCES: permission denied')
        assert.ok(lineOf(text, '~/.claude-a'))
        assert.equal(result.failed, true)
      })

      test('a candidate that itself cannot be looked at is a could-not-read line', () => {
        const dir = dirOf('.claude-b')
        const local = withDisk(fakeLocal({ dirs: [marker(dir)] }), { isDirErrors: { [dir]: 'EACCES: permission denied' } })
        const { result, text } = report(local)
        assert.equal(lineOf(text, '~/.claude-b'), '~/.claude-b: could not read: EACCES: permission denied')
        assert.equal(result.failed, true)
      })

      test('a dangling link is a could-not-read line', () => {
        const dir = dirOf('.claude-x')
        const base = fakeLocal()
        const local = withDisk(
          { ...base, names: (p) => (p === HOME ? ['.claude-x'] : []) },
          { isDirErrors: { [dir]: 'dangling link' } }
        )
        const { result, text } = report(local)
        assert.equal(lineOf(text, '~/.claude-x'), '~/.claude-x: could not read: dangling link')
        assert.ok(text.startsWith('config dirs: 1 (0 with the plugin, 0 auto update on, 0 at the newest commit, 1 could not read)'))
        assert.equal(result.failed, true)
      })

      test('a candidate with no projects folder is still skipped and not failed', () => {
        const { result, text } = report(withDisk(fakeLocal({ dirs: [dirOf('.claude-plain')] })))
        assert.equal(text, 'config dirs: 0 (0 with the plugin, 0 auto update on, 0 at the newest commit, 0 could not read)\n')
        assert.equal(result.failed, false)
      })

      test('findConfigDirs carries the error on the dir and keeps the other dirs', () => {
        const local = withDisk(fakeLocal({ dirs: [marker(dirOf('.claude-a')), badMarker] }), {
          isDirErrors: { [badMarker]: 'EACCES: permission denied' },
        })
        const found = findConfigDirs(local)
        assert.deepEqual(
          found.dirs.map((d) => [d.path, d.error]),
          [
            [dirOf('.claude-a'), undefined],
            [dirOf('.claude-b'), 'EACCES: permission denied'],
          ]
        )
        assert.equal(found.error, null)
      })
    })

    describe('finding 3: two names for one dir give one line', () => {
      const alpha = dirOf('.claude-alpha')
      const link = dirOf('.claude-link')
      const tidy = { installed: installedJson([userEntry(NEWEST)]), markets: marketsJson({ autoUpdate: true }) }
      const two = () => fakeLocal(merge(configDir('.claude-alpha', tidy), { dirs: [marker(link)] }))

      test('a link to a config dir is one dir, shown under the first name in sort order, and counted once', () => {
        const { result, text } = report(withDisk(two(), { links: { [link]: alpha, [marker(link)]: marker(alpha) } }))
        assert.equal(
          text,
          'config dirs: 1 (1 with the plugin, 1 auto update on, 1 at the newest commit, 0 could not read)\n' +
            `~/.claude-alpha: plugin installed, auto update on, ${OFF}, at the newest commit\n` +
            `${NOTE}\n`
        )
        assert.equal(result.failed, false)
      })

      test('the first name in sort order wins even when it is the link', () => {
        const first = dirOf('.claude-0link')
        const local = withDisk(fakeLocal(merge(configDir('.claude-alpha', tidy), { dirs: [marker(first)] })), { links: { [first]: alpha } })
        assert.deepEqual(findConfigDirs(local).dirs.map((d) => d.path), [first])
      })

      test('CLAUDE_CONFIG_DIR that is a link to a home dir is one dir', () => {
        const base = fakeLocal({ ...configDir('.claude-alpha', tidy), dirs: ['/srv/link', marker(alpha)], envDir: '/srv/link' })
        const local = withDisk(base, { links: { '/srv/link': alpha } })
        assert.deepEqual(findConfigDirs(local).dirs.map((d) => d.path), [alpha])
      })

      test('when the real path cannot be resolved it falls back to the resolved path and keeps both names', () => {
        const local = withDisk(two(), { links: { [link]: alpha }, realErrors: [link] })
        assert.deepEqual(findConfigDirs(local).dirs.map((d) => d.path), [alpha, link])
      })

      test('a local with no real function falls back to the resolved path', () => {
        const { real, ...rest } = withDisk(two(), { links: { [link]: alpha } })
        assert.deepEqual(findConfigDirs(rest).dirs.map((d) => d.path), [alpha, link])
      })
    })
  })
})

test('local protection preserves CI, removes the verdict and skips repo setup', () => {
  const target = { repo: 'me/demo', branch: 'main' }
  const facts = baseFacts({
    defaultBranch: 'main', pipelineLabels: true,
    allowAutoMerge: false, allowSquashMerge: false,
    protection: { ...PROTECTED, requiredChecks: ['lint', 'orchestrai/review'] },
    ciChecks: ['tests', 'orchestrai/review'],
  })
  const writes = buildWrites(target, facts)
  assert.deepEqual(writes.map(op => op.method), ['PUT'])
  assert.deepEqual(writes[0].body.required_status_checks.contexts, ['lint'])
  assert.deepEqual(planChanges({ ...facts, profile: 'local' }).changes, ['stop requiring: orchestrai/review'])
  const migrated = { ...facts, profile: 'local', protection: { ...PROTECTED, requiredChecks: ['lint'] } }
  assert.deepEqual(buildWrites(target, migrated), [])
  assert.equal(evaluate(migrated).state, 'set up')
  const verdictOnly = { ...facts, protection: { ...PROTECTED, requiredChecks: ['orchestrai/review'] } }
  assert.deepEqual(buildWrites(target, verdictOnly)[0].body.required_status_checks.contexts, [])
  const fresh = { ...facts, protection: { kind: 'none' } }
  assert.deepEqual(buildWrites(target, fresh)[0].body.required_status_checks.contexts, ['tests'])
  const ready = { ...facts, profile: 'local', ...NO_CI }
  assert.deepEqual(buildWrites(target, ready), [])
  assert.equal(evaluate(ready).state, 'set up')
  for (const change of [{ protection: { kind: 'none' } }, { protection: { kind: 'unavailable' } },
    { protection: { ...PROTECTED, enforceAdmins: false } }, { defaultBranch: null }]) {
    assert.notEqual(evaluate({ ...ready, ...change }).state, 'set up')
  }
})

test('unknown local protection never counts as verified', () => {
  for (const protection of [{ kind: 'unknown' }, { ...PROTECTED, requiredChecks: undefined },
    { ...PROTECTED, strict: undefined }]) {
    const facts = baseFacts({ ...NO_CI, profile: 'local', defaultBranch: 'main', protection })
    assert.equal(evaluate(facts).state, 'blocked')
  }
})
