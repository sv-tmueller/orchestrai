#!/usr/bin/env node
/**
 * tm-repo-guard (issues #472 and #481, batches #470 and #480).
 *
 * Check reads the GitHub state of every repo the user owns and prints one
 * state per repo: set up, not set up, or blocked. It only reads. Every read
 * goes through `guarded()`, which refuses anything outside a small allowlist,
 * so a future edit cannot quietly add a write.
 *
 * Apply previews the protection of one repo. A matching token permits one
 * validated PUT on the owner's default branch.
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// ---------------------------------------------------------------------------
// Read-only guard
// ---------------------------------------------------------------------------

const API_FLAGS = new Set(['--paginate', '--slurp'])
const PR_LIST_FLAGS = new Set(['--repo', '--state', '--limit', '--json'])

// An allowlist, not a denylist: `gh api` turns into a POST when it is given
// -f or -F, so blocking `-X` alone would miss writes.
export function isReadOnly(args) {
  if (!Array.isArray(args)) return false

  // A local call: no network, no login, so it gives no extra GitHub access.
  if (args.length === 1 && args[0] === '--version') return true

  if (args[0] === 'api') {
    const rest = args.slice(1)
    const positional = rest.filter((a) => !a.startsWith('-'))
    const flags = rest.filter((a) => a.startsWith('-'))
    if (!flags.every((f) => API_FLAGS.has(f))) return false
    if (positional.length !== 1) return false
    return !/^\/?graphql\b/.test(positional[0])
  }

  if (args[0] === 'pr' && args[1] === 'list') {
    const rest = args.slice(2)
    if (rest.length === 0 || rest.length % 2 !== 0) return false
    for (let i = 0; i < rest.length; i += 2) {
      if (!PR_LIST_FLAGS.has(rest[i])) return false
      if (rest[i + 1].startsWith('-')) return false
    }
    return true
  }

  return false
}

// The guard sits above the injected runner, so a fake runner in a test still
// goes through it.
export function guarded(run) {
  return (args) => {
    if (!isReadOnly(args)) throw new Error(`refusing a call that is not read-only: gh ${args.join(' ')}`)
    return run(args)
  }
}

// `gh api --slurp` came in gh 2.48, and the labels read uses it. Raise this
// if a read ever needs a newer flag.
const MIN_GH = { major: 2, minor: 48 }

// Check and Apply call this first, so an old gh fails with one line instead
// of a usage dump from the first read that needs a newer flag.
export function requireGh(call) {
  const res = call(['--version'])
  const m = res.code === 0 ? /^gh version (\d+)\.(\d+)\.(\d+)/.exec(res.stdout.split('\n')[0]) : null
  const need = `gh ${MIN_GH.major}.${MIN_GH.minor} or newer needed`
  if (m === null) throw new Error(`gh version unknown, ${need}`)
  const major = Number(m[1])
  const minor = Number(m[2])
  if (major < MIN_GH.major || (major === MIN_GH.major && minor < MIN_GH.minor)) {
    throw new Error(`gh ${m[1]}.${m[2]}.${m[3]} found, ${need}`)
  }
}

function ghRunner(args, input) {
  const res = spawnSync('gh', args, {
    encoding: 'utf8',
    // Stdin is closed so gh cannot stall waiting on it (#467). Only a write
    // passes input, and node closes the pipe once it has written it.
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    input,
    maxBuffer: 256 * 1024 * 1024,
    timeout: 120000,
  })
  if (res.error) throw new Error(`could not run gh: ${res.error.message}`)
  return { code: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' }
}

// ---------------------------------------------------------------------------
// Write fence (Apply only)
// ---------------------------------------------------------------------------

const CARRIED = [
  'required_linear_history',
  'required_conversation_resolution',
  'block_creations',
  'lock_branch',
  'allow_fork_syncing',
]
const PUT_KEYS = [
  'required_status_checks',
  'enforce_admins',
  'required_pull_request_reviews',
  'restrictions',
  'allow_force_pushes',
  'allow_deletions',
  ...CARRIED,
]
const REVIEW_KEYS = [
  'required_approving_review_count',
  'require_code_owner_reviews',
  'require_last_push_approval',
  'dismiss_stale_reviews',
]
const CI_BRANCH = 'orchestrai/ci-setup'
const CI_FILE = '.github/workflows/ci.yml'

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const hasExactKeys = (obj, keys) => {
  const have = Object.keys(obj).sort()
  return have.length === keys.length && [...keys].sort().every((k, i) => k === have[i])
}

function protectionPath(target) {
  return `repos/${target.repo}/branches/${encodeURIComponent(target.branch)}/protection`
}

const validApp = id => id === -1 || (Number.isSafeInteger(id) && id > 0)
const checkName = name => typeof name === 'string' && name.trim().length > 0

// GitHub refuses a body with both `contexts` and `checks`.
function validChecks(rsc) {
  if (!isObject(rsc) || typeof rsc.strict !== 'boolean') return false
  if (hasExactKeys(rsc, ['strict', 'contexts'])) {
    return Array.isArray(rsc.contexts) && rsc.contexts.every((c) => typeof c === 'string' && c !== '') &&
      // Without strict, two green PRs can merge with no test of the combination.
      (rsc.strict || rsc.contexts.length === 0)
  }
  return hasExactKeys(rsc, ['strict', 'checks']) && rsc.strict &&
    Array.isArray(rsc.checks) && rsc.checks.length > 0 && rsc.checks.every((c) =>
      isObject(c) && checkName(c.context) && (hasExactKeys(c, ['context']) ||
        (hasExactKeys(c, ['context', 'app_id']) && validApp(c.app_id))))
}

function validProtectionBody(b) {
  if (!isObject(b) || !hasExactKeys(b, PUT_KEYS)) return false
  const rpr = b.required_pull_request_reviews
  return (
    validChecks(b.required_status_checks) &&
    b.enforce_admins === true &&
    isObject(rpr) &&
    hasExactKeys(rpr, REVIEW_KEYS) &&
    rpr.required_approving_review_count === 0 &&
    rpr.require_code_owner_reviews === false &&
    rpr.require_last_push_approval === false &&
    typeof rpr.dismiss_stale_reviews === 'boolean' &&
    b.restrictions === null &&
    b.allow_force_pushes === false &&
    b.allow_deletions === false &&
    CARRIED.every((k) => typeof b[k] === 'boolean')
  )
}

export function writeArgs(op) {
  return ['api', '-X', op.method, op.path, '--input', '-']
}

export function isAllowedWrite(args, input, target) {
  if (!Array.isArray(args) || args.length !== 6) return false
  if (typeof target?.repo !== 'string' || typeof target.branch !== 'string' || !target.branch.trim()) return false
  const parts = target.repo.split('/')
  if (parts.length !== 2 || !parts.every(validPart)) return false
  const [cmd, flag, method, path, inputFlag, dash] = args
  return cmd === 'api' && flag === '-X' && method === 'PUT' &&
    path === protectionPath(target) && inputFlag === '--input' && dash === '-' && validProtectionBody(input)
}

export function writeGuarded(run, target) {
  return (args, input) => {
    if (!isAllowedWrite(args, input, target)) {
      throw new Error(`refusing a call that is not an allowed write: gh ${args.join(' ')}`)
    }
    return run(args, JSON.stringify(input))
  }
}

// ---------------------------------------------------------------------------
// Pure functions
// ---------------------------------------------------------------------------

export function selectRepos(repos, login) {
  return repos.filter((r) => r.owner?.login === login && !r.archived)
}

export function prCheckNames(prs) {
  const names = new Set()
  for (const pr of prs) {
    for (const item of pr.statusCheckRollup ?? []) {
      if (item.__typename === 'StatusContext' || (item.context && !item.name)) {
        // orchestrai/* contexts are agent verdicts, not CI.
        if (item.context && !item.context.startsWith('orchestrai/')) names.add(item.context)
      } else if (item.name && item.conclusion !== 'SKIPPED') {
        names.add(item.name)
      }
    }
  }
  return [...names].sort()
}

const isStatusContext = (item) => item.__typename === 'StatusContext' || (item.context && !item.name)
const isVerdict = (item) => typeof item.context === 'string' && item.context.startsWith('orchestrai/')

// A check that has finished, pass or fail. A run still going, or a status that
// is pending, says nothing yet about whether the check really runs.
function isCompleted(item) {
  if (isStatusContext(item)) return ['SUCCESS', 'FAILURE', 'ERROR'].includes(item.state)
  return item.status === 'COMPLETED'
}

// The names of the checks that ran: skipped ones did not, and a check that
// shows up twice counts once. Shared so the two readers cannot drift apart.
function ranNames(items) {
  return [...new Set(items.filter((i) => i.conclusion !== 'SKIPPED').map((i) => (isStatusContext(i) ? i.context : i.name)))].sort()
}

// The checks the newest finished PR ran. That PR, not the last ten together,
// says what runs today, so a retired check does not stay required for good.
export function newestChecks(prs, ciFileOnDefault) {
  const byNumber = [...prs].sort((a, b) => b.number - a.number)
  for (const pr of byNumber) {
    if (pr.isDraft === true) continue
    // The CI setup PR says what runs only once it is merged and its workflow
    // file is on the default branch (a merge into another base leaves the file
    // off it). Before that, a finished run on it must not read as CI.
    if (pr.headRefName === CI_BRANCH && !(pr.state === 'MERGED' && ciFileOnDefault === true)) continue
    const ci = (pr.statusCheckRollup ?? []).filter((item) => !isVerdict(item))
    if (ci.length === 0 || !ci.every(isCompleted)) continue
    const names = ranNames(ci)
    if (names.length > 0) return { pr: pr.number, names }
  }
  return { pr: null, names: [] }
}

export function parseError({ stdout, stderr }) {
  let body = null
  try {
    body = JSON.parse(stdout)
  } catch {
    // fall through to stderr
  }
  const status = body && body.status != null ? Number(body.status) : null
  const message =
    (body && typeof body.message === 'string' && body.message) ||
    (stderr ?? '').trim() ||
    (stdout ?? '').trim() ||
    'unknown error'
  return { status, message }
}

function readableApplyRule(body) {
  const reviews = body.required_pull_request_reviews
  return [...CARRIED, 'required_signatures'].every(key =>
    !Object.hasOwn(body, key) || typeof body[key]?.enabled === 'boolean') &&
    (!reviews || REVIEW_KEYS.slice(1).every(key => !Object.hasOwn(reviews, key) || typeof reviews[key] === 'boolean'))
}

function readableProtection(body) {
  if (!['allow_force_pushes', 'allow_deletions', 'enforce_admins'].every(key => typeof body?.[key]?.enabled === 'boolean')) return false
  const reviews = body.required_pull_request_reviews
  if (reviews != null && (!Number.isInteger(reviews.required_approving_review_count) || reviews.required_approving_review_count < 0 ||
    ['require_code_owner_reviews', 'require_last_push_approval'].some(
      key => Object.hasOwn(reviews, key) && typeof reviews[key] !== 'boolean'))) return false
  const checks = body.required_status_checks
  if (checks === null) return true
  return typeof checks?.strict === 'boolean' &&
    (Array.isArray(checks.contexts) || Array.isArray(checks.checks)) &&
    (checks.contexts === undefined || (Array.isArray(checks.contexts) && checks.contexts.every(checkName))) &&
    (checks.checks === undefined || (Array.isArray(checks.checks) &&
      checks.checks.every(c => checkName(c?.context) && (c.app_id == null || validApp(c.app_id)))))
}

export function classifyProtection({ code, stdout, stderr }, { apply = false } = {}) {
  if (code === 0) {
    const body = JSON.parse(stdout)
    if (!readableProtection(body) || (apply && !readableApplyRule(body))) return { kind: 'error', message: 'incomplete protection rule' }
    const rsc = body.required_status_checks ?? {}
    const requiredChecks = [
      ...new Set([...(rsc.contexts ?? []), ...(rsc.checks ?? []).map((c) => c.context)]),
    ].sort()
    const rpr = body.required_pull_request_reviews
    const on = (key) => body[key]?.enabled === true
    return {
      kind: 'present',
      requiredChecks,
      ...(apply && rsc.checks?.length ? { providers: rsc.checks.map(({ context, app_id }) =>
        app_id === undefined ? { context } : { context, app_id: app_id ?? -1 }) } : {}),
      prRequired: rpr != null,
      forcePushesOff: body.allow_force_pushes?.enabled !== true,
      enforceAdmins: body.enforce_admins?.enabled === true,
      // Comes back in the GET but cannot go in the PUT body.
      signaturesRequired: body.required_signatures?.enabled === true,
      strict: body.required_status_checks?.strict === true,
      deletionsOff: body.allow_deletions?.enabled !== true,
      noApprovalNeeded:
        (rpr?.required_approving_review_count ?? 0) === 0 &&
        rpr?.require_code_owner_reviews !== true &&
        rpr?.require_last_push_approval !== true,
      // The PUT replaces the whole rule, so Apply copies what it does not manage.
      carry: {
        required_linear_history: on('required_linear_history'),
        required_conversation_resolution: on('required_conversation_resolution'),
        block_creations: on('block_creations'),
        lock_branch: on('lock_branch'),
        allow_fork_syncing: on('allow_fork_syncing'),
        dismiss_stale_reviews: rpr?.dismiss_stale_reviews === true,
      },
    }
  }
  const { status, message } = parseError({ stdout, stderr })
  if (apply && status === 404 && /^Branch not found$/i.test(message)) return { kind: 'error', message }
  if (status === 404 && /^Branch not (protected|found)$/i.test(message)) return { kind: 'none' }
  if (status === 403 && /upgrade to github pro|make this repository public/i.test(message)) {
    return { kind: 'unavailable', message }
  }
  return { kind: 'error', message }
}

const TEST_FILE_PATTERNS = [
  /^.+\.test\..+$/,
  /^.+\.spec\..+$/,
  /^test_.+\.py$/,
  /^.+_test\.py$/,
  /^.+_test\.go$/,
  // Some repos name Swift tests FooTests.swift, so the plural matters.
  /^.+Tests?\.(swift|kt|java|cs)$/,
  /^.+_spec\.rb$/,
]

export function countTestFiles(paths) {
  let n = 0
  for (const path of paths) {
    const name = path.slice(path.lastIndexOf('/') + 1)
    if (TEST_FILE_PATTERNS.some((re) => re.test(name))) n++
  }
  return n
}

const VERDICT_CHECK = 'orchestrai/review'

const BLOCKED_REASON = 'branch protection is not available on the current plan'

export function planChanges(facts) {
  const { protection } = facts
  // An existing rule may require one gate that covers several observed jobs.
  const source = protection?.kind === 'present' ? protection.requiredChecks : facts.ciChecks
  const checks = (Array.isArray(source) ? source : []).filter(n => n !== VERDICT_CHECK)
  const requiredChecks = [...new Set(checks)].sort()
  const layers = ['base', ...(requiredChecks.length > 0 ? ['ci'] : [])]

  let blocked = protection?.kind === 'unavailable' ? BLOCKED_REASON : null
  if (!blocked && !facts.defaultBranch) blocked = 'unknown default branch'
  if (!blocked && protection?.kind !== 'none') {
    const verified = protection?.kind === 'present' && Array.isArray(protection.requiredChecks) &&
      ['prRequired', 'noApprovalNeeded', 'forcePushesOff', 'deletionsOff', 'enforceAdmins', 'strict']
        .every(key => typeof protection[key] === 'boolean')
    if (!verified) blocked = 'could not read protection'
  }

  // No protection reads as every item off.
  const p = protection?.kind === 'present' ? protection : null
  // The owner decided that a rule with no required checks stays as it is.
  const strict = !p || requiredChecks.length > 0 || p.strict === true

  const changes = []
  if (!blocked) {
    const have = p?.requiredChecks ?? []
    if (!p) changes.push('branch protection')
    if (!p || !p.prRequired) changes.push('PR required')
    if (p?.prRequired && !p.noApprovalNeeded) changes.push('no approving review required')
    if (!p || !p.forcePushesOff) changes.push('force pushes off')
    if (!p || !p.deletionsOff) changes.push('deletion off')
    if (!p || !p.enforceAdmins) changes.push('applies to admins')
    if (strict && !p?.strict) changes.push('up to date required')
    for (const name of requiredChecks) if (!have.includes(name)) changes.push(`required check: ${name}`)
    for (const name of have) if (!requiredChecks.includes(name)) changes.push(`stop requiring: ${name}`)
  }
  return { blocked, changes, requiredChecks, strict, layers }
}

export function evaluate(facts) {
  const { blocked, changes: missing, layers } = planChanges(facts)
  if (blocked) return { state: 'blocked', reason: blocked, missing, layers }
  return { state: missing.length > 0 ? 'not set up' : 'set up', missing, layers }
}

const CARRY_OFF = Object.fromEntries([...CARRIED, 'dismiss_stale_reviews'].map((k) => [k, false]))
export function buildWrites(target, facts) {
  const plan = planChanges(facts)
  if (plan.blocked || !plan.changes.length) return []
  const providers = (facts.protection.providers ?? []).filter(c => plan.requiredChecks.includes(c.context))
  const checks = [...providers, ...plan.requiredChecks.filter(name =>
    !providers.some(c => c.context === name)).map(context => ({ context }))]
  const carry = (facts.protection.kind === 'present' && facts.protection.carry) || CARRY_OFF
  return [{
    method: 'PUT',
    path: protectionPath(target),
    body: {
      required_status_checks: providers.length
        ? { strict: plan.strict, checks }
        : { strict: plan.strict, contexts: plan.requiredChecks },
      enforce_admins: true,
      required_pull_request_reviews: {
        required_approving_review_count: 0,
        require_code_owner_reviews: false,
        require_last_push_approval: false,
        dismiss_stale_reviews: carry.dismiss_stale_reviews === true,
      },
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
      ...Object.fromEntries(CARRIED.map((k) => [k, carry[k] === true])),
    },
  }]


}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (isObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

// Covers the exact bodies, so a confirm run can only write the plan that was
// shown. Any change in between (a new PR, a setting flipped by hand) changes it.
export function confirmToken(target, ops, protection) {
  const body = { repo: target.repo, branch: target.branch, ops, protection }
  const text = canonical(body)
  return createHash('sha256').update(text).digest('hex').slice(0, 12)
}

// ---------------------------------------------------------------------------
// Collection
// ---------------------------------------------------------------------------

function parseOk(res, what) {
  if (res.code !== 0) throw new Error(`${what}: ${parseError(res).message}`)
  return JSON.parse(res.stdout)
}

function readRepo(call, fullName) {
  return parseOk(call(['api', `repos/${fullName}`]), 'repo')
}

export function gatherFacts(call, info, requested, { apply = false } = {}) {
  // The response's own name is the one later calls and writes use.
  const fullName = info.full_name ?? requested
  const branch = encodeURIComponent(info.default_branch)

  const protection = classifyProtection(call(['api', `repos/${fullName}/branches/${branch}/protection`]), { apply })
  if (protection.kind === 'error') throw new Error(`branch protection: ${protection.message}`)

  const prs = parseOk(
    call(['pr', 'list', '--repo', fullName, '--state', 'all', '--limit', '10', '--json', 'number,isDraft,state,headRefName,statusCheckRollup']),
    'pull requests'
  )

  const treeRes = call(['api', `repos/${fullName}/git/trees/${branch}?recursive=1`])
  let testFileCount = 0
  let testFilesTruncated = false
  let treePaths = []
  if (treeRes.code === 0) {
    const tree = JSON.parse(treeRes.stdout)
    treePaths = (tree.tree ?? []).filter((t) => t.type === 'blob').map((t) => t.path)
    testFileCount = countTestFiles(treePaths)
    testFilesTruncated = tree.truncated === true
  } else if (parseError(treeRes).status !== 409) {
    // 409 is an empty repo, which has no files to count.
    throw new Error(`file tree: ${parseError(treeRes).message}`)
  }

  const labelPages = parseOk(
    call(['api', '--paginate', '--slurp', `repos/${fullName}/labels?per_page=100`]),
    'labels'
  )

  if (!Array.isArray(labelPages)) throw new Error('incomplete labels')

  // A truncated listing cannot prove the file is there, so it does not count.
  const ciFileOnDefault = !testFilesTruncated && treePaths.includes(CI_FILE)
  const { names: ciChecks } = newestChecks(prs, ciFileOnDefault)

  return {
    fullName,
    defaultBranch: info.default_branch,
    visibility: info.private ? 'private' : 'public',
    protection,
    prCount: prs.length,
    prCheckNames: prCheckNames(prs),
    ciChecks,
    testFileCount,
    testFilesTruncated,
  }
}

export function collect(run) {
  const call = guarded(run)
  requireGh(call)

  const login = parseOk(call(['api', 'user']), 'user').login
  const pages = parseOk(
    call(['api', '--paginate', '--slurp', 'user/repos?affiliation=owner&per_page=100']),
    'repo list'
  )
  const repos = selectRepos(pages.flat(), login)

  const entries = repos.map((r) => {
    try {
      const facts = gatherFacts(call, readRepo(call, r.full_name), r.full_name)
      return { repo: r.full_name, facts, result: evaluate(facts) }
    } catch (err) {
      return { repo: r.full_name, error: err.message }
    }
  })
  return { login, entries }
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

function protectionState({ kind, requiredChecks }) {
  if (kind === 'unavailable') return 'not available on the current plan'
  if (kind === 'none') return 'no rule'
  return requiredChecks.length > 0 ? 'rule with required checks' : 'rule with no required checks'
}

export function render({ login, entries }) {
  const count = (state) => entries.filter((e) => e.result?.state === state).length
  const unreadable = entries.filter((e) => e.error !== undefined).length
  const lines = [
    `repo-guard for ${login}: ${entries.length} repos (${count('set up')} set up, ${count('not set up')} not set up, ${count('blocked')} blocked, ${unreadable} could not read)`,
  ]

  for (const e of entries) {
    lines.push('')
    if (e.error !== undefined) {
      lines.push(`${e.repo}: could not read: ${e.error}`)
      continue
    }
    const { facts, result } = e
    lines.push(`${e.repo}: ${result.state}`)
    lines.push(`  visibility: ${facts.visibility}`)
    lines.push(`  protection: ${protectionState(facts.protection)}`)
    if (facts.protection.kind !== 'unavailable') {
      const p = facts.protection.kind === 'present' ? facts.protection : {}
      lines.push(`  applies to admins: ${p.enforceAdmins ? 'yes' : 'no'}`)
      lines.push(`  up to date required: ${p.strict ? 'yes' : 'no'}`)
    }
    const required = facts.protection.kind === 'present' ? facts.protection.requiredChecks : []
    lines.push(`  required checks: ${required.length > 0 ? required.join(', ') : 'none'}`)
    lines.push(`  layers: ${result.layers.join(', ')}`)
    if (result.reason) lines.push(`  blocked: ${result.reason}`)
    if (result.missing.length > 0) lines.push(`  missing: ${result.missing.join(', ')}`)
    const names = facts.prCheckNames.length > 0 ? facts.prCheckNames.join(', ') : 'none'
    lines.push(`  PR checks (${facts.prCount} PR${facts.prCount === 1 ? '' : 's'} read): ${names}`)
    lines.push(`  test files: ${facts.testFilesTruncated ? 'at least ' : ''}${facts.testFileCount}`)
  }
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

const NAME_PART = /^[A-Za-z0-9_.-]+$/
const validPart = (p) => NAME_PART.test(p) && !p.startsWith('-') && !p.startsWith('.')

const USAGE = 'usage: repo-guard.mjs apply <repo> [--confirm <token>]'

function parseApplyArgs(argv) {
  let confirm = null
  const repos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--confirm') {
      const value = argv[i + 1]
      if (confirm !== null || value === undefined || value.startsWith('-')) return { error: `${USAGE} (--confirm needs one token)` }
      confirm = value
      i++
    } else if (a.startsWith('-')) {
      return { error: `${USAGE} (unknown option ${a})` }
    } else {
      repos.push(a)
    }
  }
  if (repos.length !== 1) return { error: `${USAGE} (name exactly one repo)` }
  const parts = repos[0].split('/')
  if (parts.length > 2 || !parts.every(validPart)) return { error: `refusing: invalid repo name: ${repos[0]}` }
  return {
    confirm,
    owner: parts.length === 2 ? parts[0] : null,
    name: parts[parts.length - 1],
  }
}

const refusal = (message) => ({ code: 2, text: `refusing: ${message}\nnothing written\n` })
const readFailure = (message) => ({ code: 1, text: `could not read: ${message}\nnothing written\n` })

function opText(op) {
  return `${op.method} ${op.path}`
}

function planText(target, plan, ops, token) {
  const lines = [`${target.repo}: not set up (default branch ${target.branch})`]
  lines.push('changes:')
  for (const c of plan.changes) lines.push(`  ${c}`)
  lines.push(`required checks after apply: ${plan.requiredChecks.length > 0 ? plan.requiredChecks.join(', ') : 'none'}`)
  lines.push('writes:')
  for (const op of ops) lines.push(`  ${opText(op)}`)
  lines.push(`confirm token: ${token}`)
  return lines.join('\n') + '\n'
}

const signedCommitsProblem = (target, facts, ops) =>
  facts.protection.signaturesRequired && ops.some((o) => o.method === 'PUT')
    ? `${target.repo} requires signed commits, and the protection PUT may reset that`
    : null

const signedCommitsRefusal = (target, facts, ops) => {
  const problem = signedCommitsProblem(target, facts, ops)
  return problem === null ? null : refusal(problem)
}

// ---------------------------------------------------------------------------
export function runApply(run, argv) {
  const args = parseApplyArgs(argv)
  if (args.error) return { code: 2, text: `${args.error}\n` }

  const call = guarded(run)
  let login
  try {
    requireGh(call)
    login = parseOk(call(['api', 'user']), 'user').login
    if (typeof login !== 'string' || !validPart(login)) return refusal('unknown account')
  } catch (err) {
    return readFailure(err.message)
  }
  if (args.owner !== null && args.owner.toLowerCase() !== login.toLowerCase()) {
    return refusal(`owner ${args.owner} is not your own account (${login})`)
  }

  const requested = `${login}/${args.name}`
  let facts
  try {
    const info = readRepo(call, requested)
    if (info.owner?.type !== 'User') return refusal(`${requested} is owned by an organization or an unknown owner type, not a user`)
    if (info.owner?.login?.toLowerCase() !== login.toLowerCase()) return refusal(`the repo owner is ${info.owner?.login}, not ${login}`)
    if (typeof info.archived !== 'boolean') return refusal('unknown archive state')
    if (info.archived === true) return refusal(`${requested} is archived`)
    if (info.full_name?.toLowerCase() !== requested.toLowerCase()) return refusal('repo name does not match the request')
    if (typeof info.default_branch !== 'string' || !info.default_branch.trim()) return refusal('unknown default branch')
    facts = gatherFacts(call, info, requested, { apply: true })
  } catch (err) {
    return readFailure(err.message)
  }

  const target = { repo: facts.fullName, branch: facts.defaultBranch }
  const plan = planChanges(facts)
  if (plan.blocked) return refusal(`${target.repo} is blocked: ${plan.blocked}`)
  const ops = buildWrites(target, facts)
  if (ops.length === 0) {
    if (args.confirm !== null) return { code: 2, text: 'plan changed since it was shown, nothing written\n' }
    return { code: 0, text: `${target.repo}: set up, nothing to change\n` }
  }
  const signed = signedCommitsRefusal(target, facts, ops)
  if (signed) return signed
  const token = confirmToken(target, ops, facts.protection)
  if (args.confirm === null) return { code: 0, text: planText(target, plan, ops, token) }
  if (args.confirm !== token) return { code: 2, text: 'plan changed since it was shown, nothing written\n' }

  const lines = []
  const failed = writeOps(writeGuarded(run, target), ops, lines)
  return rereadAndReport(call, login, target, lines, failed, plan.requiredChecks, facts.protection.providers)
}

// Writes the ops in order and stops at the first failure. Returns whether it
// stopped. A refusal by the fence counts as a failure, like a failed write.
function writeOps(write, ops, lines) {
  for (const op of ops) {
    let res
    try {
      res = write(writeArgs(op), op.body)
    } catch (err) {
      res = { code: 1, stdout: '', stderr: err.message }
    }
    if (res.code !== 0) {
      lines.push(`write failed: ${opText(op)}: ${parseError(res).message}`)
      lines.push('stopped here, no further writes were attempted')
      return true
    }
    lines.push(`wrote: ${opText(op)}`)
  }
  return false
}

// Re-reads through the read guard so the printed state is what GitHub holds.
// The exit code is 0 only when no write failed and the repo reads as set up.
function rereadAndReport(call, login, target, lines, failed, requiredChecks, providers = []) {
  try {
    const after = gatherFacts(call, readRepo(call, target.repo), target.repo, { apply: true })
    if (!failed && (requiredChecks.some(name => !after.protection.requiredChecks?.includes(name)) ||
      providers.some(({ context, app_id }) => requiredChecks.includes(context) && app_id !== undefined &&
        !after.protection.providers?.some(c => c.context === context && c.app_id === app_id)))) {
      throw new Error('required CI differs from the preview')
    }
    const result = evaluate(after)
    lines.push(render({ login, entries: [{ repo: target.repo, facts: after, result }] }).trimEnd())
    return { code: !failed && result.state === 'set up' ? 0 : 1, text: lines.join('\n') + '\n' }
  } catch (err) {
    lines.push(`could not re-read the repo: ${err.message}`)
    return { code: 1, text: lines.join('\n') + '\n' }
  }
}

export function main(argv = process.argv.slice(2)) {
  try {
    if (argv.length === 0) {
      const result = collect(ghRunner)
      process.stdout.write(render(result))
      if (result.entries.some((e) => e.error !== undefined)) process.exitCode = 1
    } else if (argv[0] === 'apply') {
      const out = runApply(ghRunner, argv.slice(1))
      process.stdout.write(out.text)
      process.exitCode = out.code
    } else {
      process.stderr.write(`repo-guard: unknown argument ${argv[0]}\n${USAGE}\n`)
      process.exitCode = 2
    }
  } catch (err) {
    process.stderr.write(`repo-guard: ${err.message}\n`)
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main()
}
