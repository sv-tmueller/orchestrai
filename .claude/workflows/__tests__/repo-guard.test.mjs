/**
 * Tests for tm-repo-guard: the read-only check (issue #472, batch #470),
 * and apply (issue #481).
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

import {
  isReadOnly,
  guarded,
  selectRepos,
  prCheckNames,
  newestChecks,
  classifyProtection,
  countTestFiles,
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

  const parse = (over = {}) => classifyProtection({ code: 0, stdout: JSON.stringify({
    required_status_checks: null,
    allow_force_pushes: { enabled: false },
    allow_deletions: { enabled: false },
    enforce_admins: { enabled: true },
    ...over,
  }) })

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
    assert.deepEqual(parse(body), {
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
    const read = (body) => parse(body).signaturesRequired
    assert.deepEqual(
      [read({ required_signatures: { enabled: true } }), read({ required_signatures: { enabled: false } }), read({})],
      [true, false, false]
    )
  })

  test('reads enabled protection settings and rejects omitted toggles', () => {
    const rule = parse({
      enforce_admins: { enabled: false },
      allow_deletions: { enabled: true },
      allow_force_pushes: { enabled: true },
    })
    assert.equal(rule.enforceAdmins, false)
    assert.equal(rule.deletionsOff, false)
    assert.equal(rule.forcePushesOff, false)
    for (const key of ['enforce_admins', 'allow_deletions', 'allow_force_pushes']) {
      assert.equal(parse({ [key]: undefined }).kind, 'error')
    }
  })

  test('status checks must show strict setting, and null is valid', () => {
    const on = parse({ required_status_checks: { strict: true, contexts: ['lint'] } })
    const off = parse({ required_status_checks: { strict: false, contexts: ['lint'] } })
    const nul = parse({ required_status_checks: null })
    assert.deepEqual([on.strict, off.strict, nul.strict], [true, false, false])
  })

  test('no approval is needed only at count 0 with no code-owner review and no last-push approval', () => {
    const at = (reviews) => parse({ required_pull_request_reviews: reviews })
    assert.equal(at({ required_approving_review_count: 0 }).noApprovalNeeded, true)
    assert.equal(at({}).kind, 'error')
    assert.equal(at({ required_approving_review_count: 1 }).noApprovalNeeded, false)
    assert.equal(at({ required_approving_review_count: 0, require_code_owner_reviews: true }).noApprovalNeeded, false)
    assert.equal(at({ required_approving_review_count: 0, require_last_push_approval: true }).noApprovalNeeded, false)
  })

  test('carry holds the six values Apply copies over', () => {
    const got = parse({
      required_pull_request_reviews: { required_approving_review_count: 0, dismiss_stale_reviews: true },
      required_linear_history: { enabled: true },
      required_conversation_resolution: { enabled: true },
      block_creations: { enabled: true },
      lock_branch: { enabled: true },
      allow_fork_syncing: { enabled: true },
    })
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
      const got = parse(body)
      assert.equal(got.prRequired, false)
      assert.deepEqual(got.requiredChecks, [])
    }
  })

  test('missing status evidence and malformed check entries cannot verify protection', () => {
    const body = {
      required_pull_request_reviews: { required_approving_review_count: 0 },
      allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false }, enforce_admins: { enabled: true },
    }
    const read = value => classifyProtection({ code: 0, stdout: JSON.stringify(value) })
    assert.equal(read(body).kind, 'error')
    assert.equal(read({ ...body, required_status_checks: null }).kind, 'present')
    for (const checks of [{ contexts: [' '] }, { checks: [{ context: ' ' }] },
      { checks: [{ context: 'lint', app_id: 0 }] }, { checks: [{ context: 'lint', app_id: '42' }] }]) {
      assert.equal(read({ ...body, required_status_checks: { strict: false, ...checks } }).kind, 'error')
    }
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

const CARRY_FALSE = {
  required_linear_history: false,
  required_conversation_resolution: false,
  block_creations: false,
  lock_branch: false,
  allow_fork_syncing: false,
  dismiss_stale_reviews: false,
}
const OLD_LABEL = { name: 'size:S', color: 'c2e0c6', description: 'Under 1 hour. One focused change.' }
const PROTECTED = {
  kind: 'present',
  requiredChecks: ['Unit tests'],
  prRequired: true,
  forcePushesOff: true,
  enforceAdmins: true,
  strict: true,
  deletionsOff: true,
  noApprovalNeeded: true,
  carry: CARRY_FALSE,
}
const baseFacts = (over = {}) => ({
  defaultBranch: 'main',
  visibility: 'public',
  protection: PROTECTED,
  prCheckNames: ['Unit tests'],
  ciChecks: ['Unit tests'],
  testFileCount: 5,
  ...over,
})
const NO_CI = { ciChecks: [], prCheckNames: [], protection: { ...PROTECTED, requiredChecks: [] } }

// One entry per case that the plan must tell apart.
const FIXTURES = {
  'fully set up': baseFacts(),
  'no protection': baseFacts({ protection: { kind: 'none' } }),
  'PR not required': baseFacts({ protection: { ...PROTECTED, prRequired: false } }),
  'approving count above 0': baseFacts({ protection: { ...PROTECTED, noApprovalNeeded: false } }),
  'force pushes on': baseFacts({ protection: { ...PROTECTED, forcePushesOff: false } }),
  'deletion on': baseFacts({ protection: { ...PROTECTED, deletionsOff: false } }),
  'not applied to admins': baseFacts({ protection: { ...PROTECTED, enforceAdmins: false } }),
  'strict off': baseFacts({ protection: { ...PROTECTED, strict: false } }),
  'observed check is not required': baseFacts({ ciChecks: ['Unit tests', 'lint'] }),
  blocked: baseFacts({ protection: { kind: 'unavailable', message: 'Upgrade to GitHub Pro' } }),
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
    assert.deepEqual(got.changes, [])
    assert.deepEqual(got.requiredChecks, ['Unit tests'])
    assert.deepEqual(got.layers, ['base', 'ci'])
  })

  test('no protection lists every protection item and the observed checks', () => {
    const got = planChanges(baseFacts({ protection: { kind: 'none' }, allowAutoMerge: false, allowSquashMerge: false }))
    assert.deepEqual(got.changes, [
      'branch protection',
      'PR required',
      'force pushes off',
      'deletion off',
      'applies to admins',
      'up to date required',
      'required check: Unit tests',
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
        required_status_checks: { strict: true, contexts: ['Unit tests'] },
        required_pull_request_reviews: { required_approving_review_count: 0, require_code_owner_reviews: true },
        allow_force_pushes: { enabled: false },
        allow_deletions: { enabled: false },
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

  test('strict off is turned on for a rule with required checks and for a new rule', () => {
    assert.deepEqual(planChanges(FIXTURES['strict off']).changes, ['up to date required'])
    assert.deepEqual(planChanges(baseFacts()).changes, [])
    for (const ciChecks of [['Unit tests'], []]) {
      const facts = baseFacts({ ciChecks, protection: { kind: 'none' } })
      assert.ok(planChanges(facts).changes.includes('up to date required'))
      assert.equal(buildWrites(TARGET, facts)[0].body.required_status_checks.strict, true)
    }
  })

  test('observed jobs add no requirement to an existing rule', () => {
    const got = planChanges(FIXTURES['observed check is not required'])
    assert.deepEqual(got.changes, [])
    assert.deepEqual(got.requiredChecks, ['Unit tests'])
  })

  test('an existing rule with no required checks stays that way, with strict on or off', () => {
    for (const strict of [true, false]) {
      const protection = { ...PROTECTED, requiredChecks: [], strict }
      const got = planChanges(baseFacts({ protection }))
      assert.deepEqual(got.changes, [])
      assert.deepEqual(got.requiredChecks, [])
      const [put] = buildWrites(TARGET, baseFacts({ protection: { ...protection, enforceAdmins: false } }))
      assert.deepEqual(put.body.required_status_checks, { strict, contexts: [] })
    }
  })

  test('unavailable protection is blocked and yields no changes', () => {
    const got = planChanges(FIXTURES.blocked)
    assert.match(got.blocked, /not available on the current plan/)
    assert.deepEqual(got.changes, [])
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
    assert.deepEqual(got.layers, ['base', 'ci'])
  })

  test('no protection: not set up, with the base items missing', () => {
    const got = evaluate(baseFacts({ ...NO_CI, protection: { kind: 'none' } }))
    assert.equal(got.state, 'not set up')
    assert.deepEqual(got.missing.slice(0, 3), ['branch protection', 'PR required', 'force pushes off'])
  })

  test('the missing list is the change list', () => {
    for (const [name, facts] of Object.entries(FIXTURES)) {
      assert.deepEqual(evaluate(facts).missing, planChanges(facts).changes, name)
    }
  })

  test('protection gaps show as missing', () => {
    assert.deepEqual(evaluate(FIXTURES['not applied to admins']).missing, ['applies to admins'])
    assert.deepEqual(evaluate(FIXTURES['strict off']).missing, ['up to date required'])
    assert.deepEqual(evaluate(FIXTURES['deletion on']).missing, ['deletion off'])
    assert.deepEqual(evaluate(FIXTURES['approving count above 0']).missing, ['no approving review required'])
  })

  test('protection not available on the plan is blocked', () => {
    const got = evaluate(FIXTURES.blocked)
    assert.equal(got.state, 'blocked')
    assert.match(got.reason, /not available on the current plan/)
    assert.deepEqual(got.missing, [])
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
      required_status_checks: { strict: true, contexts: ['Unit tests'] },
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
        ['octo/widget-api', 'set up'],
        ['octo/private-notes', 'blocked'],
        ['octo/blank-repo', 'not set up'],
      ]
    )
  })

  test('reports checks from older PRs without changing existing protection', () => {
    const widget = collect(recordingRunner().run).entries.find((e) => e.repo === 'octo/widget-api')
    assert.deepEqual(widget.facts.ciChecks, ['Unit tests'])
    assert.deepEqual(widget.facts.prCheckNames, ['Unit tests', 'Version bump guard'])
    assert.deepEqual(widget.result.missing, [])
    assert.equal(widget.result.state, 'set up')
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
      assert.deepEqual(widget.result.missing, [])
    })

    test('a name only on a newer draft PR is not listed', () => {
      const widget = widgetWith([pr(13, [check('Unit tests'), check('lint')], true), pr(12, [check('Unit tests')])])
      assert.deepEqual(widget.result.missing, [])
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
        assert.equal(widget.result.state, 'set up')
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
      assert.deepEqual(widget.result.missing, [])
    })

    test('unsorted PRs do not change existing protection', () => {
      const widget = widgetWith([
        pr(12, [check('Unit tests')]),
        pr(14, [check('lint')], true),
        pr(13, [check('Unit tests'), running('e2e')]),
        pr(11, [check('Old')]),
      ])
      assert.deepEqual(widget.result.missing, [])
    })

    test('with no deciding PR nothing is listed', () => {
      const widget = widgetWith([pr(13, [running('lint')]), pr(12, [check('Old')], true)])
      assert.deepEqual(widget.facts.ciChecks, [])
      assert.deepEqual(widget.result.missing, [])
    })
  })

  test('a workflow file with empty PR rollups means no CI layer', () => {
    const { run } = recordingRunner()
    const notes = collect(run).entries.find((e) => e.repo === 'octo/private-notes')
    assert.deepEqual(notes.facts.prCheckNames, [])
    assert.equal(notes.facts.prCount, 1)
    assert.equal(notes.result.layers.includes('ci'), false)
  })

  test('an empty repo counts as zero test files and none for protection', () => {
    const { run } = recordingRunner()
    const blank = collect(run).entries.find((e) => e.repo === 'octo/blank-repo')
    assert.equal(blank.facts.testFileCount, 0)
    assert.deepEqual(blank.facts.protection, { kind: 'none' })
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
    assert.match(render(result), /widget-api: could not read:[^\n]*Server Error/)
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
      protection: {
        kind: 'present',
        requiredChecks: ['Unit tests'],
        prRequired: true,
        forcePushesOff: true,
        enforceAdmins: true,
        strict: false,
      },
      prCount: 3,
      prCheckNames: ['Unit tests'],
      testFileCount: 4,
      ...facts,
    },
    result,
  })
  const setUp = { state: 'set up', missing: [], layers: ['base', 'ci'] }

  test('prints a summary of counts per state and one block per repo', () => {
    const text = render({
      login: 'octo',
      entries: [
        entry('octo/a', { state: 'set up', missing: [], layers: ['base', 'ci'] }),
        entry('octo/b', { state: 'not set up', missing: ['applies to admins'], layers: ['base'] }),
        entry('octo/c', { state: 'blocked', reason: 'branch protection is not available on the current plan', missing: [], layers: ['base'] }),
        { repo: 'octo/d', error: 'Server Error' },
      ],
    })
    assert.match(text, /4 repos/)
    assert.match(text, /1 set up, 1 not set up, 1 blocked, 1 could not read/)
    assert.match(text, /octo\/b: not set up/)
    assert.match(text, /missing: applies to admins/)
    assert.match(text, /octo\/c: blocked/)
    assert.match(text, /not available on the current plan/)
    assert.match(text, /octo\/d: could not read: Server Error/)
  })

  test('shows how many PRs were read next to the check names', () => {
    const text = render({
      login: 'octo',
      entries: [entry('octo/a', { state: 'set up', missing: [], layers: ['base', 'ci'] })],
    })
    assert.match(text, /PR checks \(3 PRs read\): Unit tests/)
  })

  test('says none when PRs exist without checks, and shows the PR count for no PRs', () => {
    const result = { state: 'set up', missing: [], layers: ['base'] }
    const some = render({ login: 'o', entries: [entry('o/a', result, { prCheckNames: [], prCount: 2 })] })
    const zero = render({ login: 'o', entries: [entry('o/a', result, { prCheckNames: [], prCount: 0 })] })
    assert.match(some, /PR checks \(2 PRs read\): none/)
    assert.match(zero, /PR checks \(0 PRs read\): none/)
  })

  test('prints "at least N" for a truncated tree', () => {
    const text = render({
      login: 'o',
      entries: [
        entry(
          'o/a',
          { state: 'set up', missing: [], layers: ['base'] },
          { testFileCount: 7, testFilesTruncated: true }
        ),
      ],
    })
    assert.match(text, /test files: at least 7/)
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
        entry('o/a', { state: 'not set up', missing: ['branch protection'], layers: ['base'] }, {
          protection: { kind: 'none' },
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
          { state: 'blocked', reason: 'branch protection is not available on the current plan', missing: [], layers: ['base'] },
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
    const off = render({ login: 'o', entries: [entry('o/a', setUp, { protection })] })
    assert.match(off, /^ {2}applies to admins: no$/m)
    assert.match(off, /^ {2}up to date required: no$/m)

    const none = render({ login: 'o', entries: [entry('o/a', setUp, { protection: { kind: 'none' } })] })
    assert.match(none, /^ {2}applies to admins: no$/m)
    assert.match(none, /^ {2}up to date required: no$/m)
  })

  test('leaves out the two protection lines when protection is not available', () => {
    const text = render({
      login: 'o',
      entries: [entry('o/a', { state: 'blocked', reason: 'x', missing: [], layers: ['base'] }, { protection: { kind: 'unavailable' } })],
    })
    assert.doesNotMatch(text, /applies to admins/)
    assert.doesNotMatch(text, /up to date required/)
  })

  test('uses no em dashes', () => {
    const text = render({
      login: 'o',
      entries: [entry('o/a', { state: 'set up', missing: [], layers: ['base'] })],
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

const noProtection = baseFacts({ protection: { kind: 'none' } })

// ---------------------------------------------------------------------------
// buildWrites
// ---------------------------------------------------------------------------
describe('buildWrites', () => {
  const putBody = (over = {}) => ({
    required_status_checks: { strict: true, contexts: ['Unit tests'] },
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
    assert.deepEqual(buildWrites(TARGET, noProtection), [
      { method: 'PUT', path: 'repos/octo/widget/branches/main/protection', body: putBody() },
    ])
  })

  test('copied values pass through into the PUT', () => {
    const facts = baseFacts({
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

  test('accepts a rule with no required checks, with strict on or off', () => {
    for (const strict of [true, false]) {
      assert.equal(isAllowedWrite(putArgs, okPut({ required_status_checks: { strict, contexts: [] } }), TARGET), true)
    }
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
    ['strict off and a required check', okPut({ required_status_checks: { strict: false, contexts: ['Unit tests'] } })],
    ['strict off and a required check of one app', okPut({ required_status_checks: { strict: false, contexts: [], checks: [{ context: 'Unit tests', app_id: 7 }] } })],
    ['a strict value that is not a boolean', okPut({ required_status_checks: { strict: 'true', contexts: ['Unit tests'] } })],
    ['checks next to contexts', okPut({ required_status_checks: { strict: true, contexts: [], checks: [] } })],
    ['an empty context name', okPut({ required_status_checks: { strict: true, contexts: [''] } })],
    ['contexts not an array', okPut({ required_status_checks: { strict: true, contexts: 'Unit tests' } })],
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
    const retired = [patch, labelPost(OLD_LABEL), labelPatch(OLD_LABEL)].map(op => ({args: writeArgs(op), body: op.body}))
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
    required_status_checks: { strict: true, contexts: ['Unit tests'], checks: [{ context: 'Unit tests', app_id: null }] },
    enforce_admins: { enabled: true },
    required_pull_request_reviews: { required_approving_review_count: 0 },
    allow_force_pushes: { enabled: false },
    allow_deletions: { enabled: false },
  }

  // Fully set up when the six labels exist: the review check is required with them.
  const REVIEWED_PROTECTION = {
    ...SET_UP_PROTECTION,
    required_status_checks: { strict: true, contexts: ['Unit tests', 'orchestrai/review'] },
  }

  describe('Apply', () => {
    function fixture(over = {}) {
      const fake = makeFake({ protection: REVIEWED_PROTECTION, ...over })
      const invoke = (...args) => runApply(fake.run, ['widget', ...args])
      return { fake, invoke }
    }

    test('a preview gives a token and writes nothing', () => {
      for (const protection of [null, REVIEWED_PROTECTION]) {
        const { invoke, fake } = fixture({ protection })
        assert.ok(tokenOf(invoke().text))
        assert.doesNotMatch(invoke().text, /machine|mark/)
        assert.deepEqual(fake.state.writes, [])
      }
    })

    test('retired options are usage errors before any read or write', () => {
      for (const options of [['--local'], ['--test', 'test'], ['--install', 'install'], ['--install', 'install', '--test', 'test']]) {
        const { invoke, fake } = fixture()
        const result = invoke(...options)
        assert.equal(result.code, 2)
        assert.match(result.text, /usage/)
        assert.doesNotMatch(result.text, /confirm token|gh api|\[--local\]/)
        assert.deepEqual(fake.state.calls, [])
      }
    })

    test('one confirmed token makes one PUT and shows the result', () => {
      const { invoke, fake } = fixture()
      const token = tokenOf(invoke().text)
      assert.equal(invoke('--confirm', 'bad').code, 2)
      assert.deepEqual(fake.state.writes, [])
      const result = invoke('--confirm', token)
      assert.equal(result.code, 0, result.text)
      assert.match(result.text, /octo\/widget: set up/)
      assert.deepEqual(fake.state.writes.map((op) => op.method), ['PUT'])
      assert.match(invoke().text, /nothing to change/)
      assert.equal(invoke('--confirm', token).code, 2)
      assert.equal(fake.state.writes.length, 1)
    })

    test('turns on the up-to-date requirement of an existing rule', () => {
      const required_status_checks = { ...SET_UP_PROTECTION.required_status_checks, strict: false }
      const { invoke, fake } = fixture({ protection: { ...SET_UP_PROTECTION, required_status_checks } })
      const preview = invoke()
      assert.match(preview.text, /changes:\n  up to date required\n/)
      assert.equal(invoke('--confirm', tokenOf(preview.text)).code, 0)
      assert.equal(fake.state.writes[0].body.required_status_checks.strict, true)
      assert.match(invoke().text, /nothing to change/)
    })

    test('a reread with the up-to-date requirement off cannot report success', () => {
      const { invoke, fake } = fixture()
      const token = tokenOf(invoke().text)
      const run = (args, input) => {
        const response = fake.run(args, input)
        if (input) fake.state.protection.required_status_checks.strict = false
        return response
      }
      assert.equal(runApply(run, ['widget', '--confirm', token]).code, 1)
    })

    test('keeps required apps, including multiple providers for one check', () => {
      const checks = [{ context: 'lint', app_id: 7 }, { context: 'lint', app_id: 8 }, { context: 'test', app_id: null }]
      const protection = { ...SET_UP_PROTECTION, required_status_checks: {
        strict: false, contexts: ['lint', 'test', 'orchestrai/review'], checks,
      } }
      const { invoke, fake } = fixture({ protection })
      const token = tokenOf(invoke().text)
      assert.ok(token)
      checks[0].app_id = 9
      assert.equal(invoke('--confirm', token).code, 2)
      assert.deepEqual(fake.state.writes, [])
      assert.equal(invoke('--confirm', tokenOf(invoke().text)).code, 0)
      assert.deepEqual(fake.state.writes[0].body.required_status_checks, {
        strict: true, contexts: [], checks: [checks[0], checks[1], { context: 'test', app_id: -1 }],
      })
    })

    test('unknown archive state or a missing default branch cannot authorize setup', () => {
      for (const over of [{ repo: { archived: undefined } }, { protectionError: fail(404, 'Branch not found') }]) {
        assert.equal(tokenOf(fixture(over).invoke().text), undefined)
      }
    })

    test('a reread missing required CI cannot report success', () => {
      const { invoke, fake } = fixture()
      const token = tokenOf(invoke().text)
      const run = (args, input) => {
        const response = fake.run(args, input)
        if (input) fake.state.protection.required_status_checks = null
        return response
      }
      assert.equal(runApply(run, ['widget', '--confirm', token]).code, 1)
    })

    test('incomplete protection cannot authorize a replacement PUT', () => {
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
        const { invoke } = fixture({ protection: { ...REVIEWED_PROTECTION, ...change } })
        const preview = invoke()
        assert.notEqual(preview.code, 0, preview.text)
        assert.doesNotMatch(preview.text, /confirm token/)
      }
    })

    test('a failed PUT exits 1, and a new preview can retry it', () => {
      const { fake, invoke } = fixture({ failPut: fail(500, 'failed') })
      const failed = invoke('--confirm', tokenOf(invoke().text))
      assert.equal(failed.code, 1)
      assert.match(failed.text, /write failed/)
      fake.state.failPut = null
      assert.equal(invoke('--confirm', tokenOf(invoke().text)).code, 0)
      assert.deepEqual(fake.state.writes.map((op) => op.method), ['PUT', 'PUT'])
    })
  })

  describe('refusals', () => {
    const refused = (name, make, argv, pattern) => {
      test(`refuses ${name} and writes nothing`, () => {
        const fake = make()
        const { code, text } = runApply(fake.run, argv)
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
        const { code, text } = runApply(fake.run, ['widget'])
        assert.equal(code, 2)
        assert.match(text, /requires signed commits/)
        assert.equal(tokenOf(text), undefined)
        assert.doesNotMatch(text, /confirm token/)
        assert.deepEqual(fake.state.writes, [])
        assert.equal(fake.state.calls.some((c) => !isReadOnly(c.args)), false)
      })

      test('a PUT in the plan is refused with any --confirm token, and nothing is written', () => {
        const fake = makeFake({ protection: incomplete, repo: { allow_auto_merge: true, allow_squash_merge: true } })
        const { code, text } = runApply(fake.run, ['widget', '--confirm', 'abcdefabcdef'])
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
      const { code, text } = runApply(fake.run, ['widget'])
      assert.equal(code, 1)
      assert.match(text, /Server Error/)
      assert.deepEqual(fake.state.writes, [])
    })

    test('a refusal with --confirm still writes nothing', () => {
      const fake = makeFake({ repo: { archived: true } })
      const { code } = runApply(fake.run, ['widget', '--confirm', 'abcdefabcdef'])
      assert.equal(code, 2)
      assert.deepEqual(fake.state.writes, [])
    })
  })
})

test('local planning keeps the required gate without observed jobs or merge options', () => {
  const compliant = baseFacts({
    defaultBranch: 'main', pipelineLabels: true,
    allowAutoMerge: false, allowSquashMerge: false, ciChecks: [], prCheckNames: [],
    protection: { ...PROTECTED, requiredChecks: ['gate'] },
  })
  assert.deepEqual(planChanges(compliant).requiredChecks, ['gate'])
  assert.deepEqual(planChanges(compliant).changes, [])
  assert.equal(evaluate(compliant).state, 'set up')
  const obsolete = { ...compliant, protection: { ...PROTECTED, requiredChecks: ['gate', 'orchestrai/review'] } }
  assert.deepEqual(planChanges(obsolete).requiredChecks, ['gate'])
  assert.deepEqual(planChanges(obsolete).changes, ['stop requiring: orchestrai/review'])
  assert.equal(evaluate(obsolete).state, 'not set up')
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
  assert.deepEqual(planChanges(facts).changes, ['stop requiring: orchestrai/review'])
  const migrated = { ...facts, protection: { ...PROTECTED, requiredChecks: ['lint'] } }
  assert.deepEqual(buildWrites(target, migrated), [])
  assert.equal(evaluate(migrated).state, 'set up')
  const verdictOnly = { ...facts, protection: { ...PROTECTED, requiredChecks: ['orchestrai/review'] } }
  assert.deepEqual(buildWrites(target, verdictOnly)[0].body.required_status_checks.contexts, [])
  const fresh = { ...facts, protection: { kind: 'none' } }
  assert.deepEqual(buildWrites(target, fresh)[0].body.required_status_checks.contexts, ['tests'])
  const ready = { ...facts, ...NO_CI }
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
    const facts = baseFacts({ ...NO_CI, protection })
    assert.equal(evaluate(facts).state, 'blocked')
  }
})
