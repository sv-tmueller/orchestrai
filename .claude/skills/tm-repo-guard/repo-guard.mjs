#!/usr/bin/env node
/**
 * tm-repo-guard (issues #472 and #481, batches #470 and #480).
 *
 * Check reads the GitHub state of every repo the user owns and prints one
 * state per repo: set up, not set up, or blocked. It only reads. Every read
 * goes through `guarded()`, which refuses anything outside a small allowlist,
 * so a future edit cannot quietly add a write.
 *
 * Check also prints one line per Claude Code config dir (issue #502): whether
 * the plugin is installed, whether auto update is on, and whether the installed
 * copy is the newest commit. The dir facts come from each dir's plugin files;
 * the newest commit is one more read through `guarded()`. Nothing is written.
 * Issue #542 adds a fourth fact: whether bypass is the default mode in that
 * dir's settings.json, and a warning when bypass is on and the plugin (so the
 * guard) is missing or switched off there. Only that one file and key is read.
 *
 * Apply previews local protection and machine enrollment. A matching token
 * permits the mark and a validated PUT on the owner's default branch.
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { addLocalRepo, machineState, readLocalRepos } from '../../guard/repo-state.mjs'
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
const HEAD_SHA = /^[0-9a-f]{40}$/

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

function validProtectionBody(b) {
  if (!isObject(b) || !hasExactKeys(b, PUT_KEYS)) return false
  const rsc = b.required_status_checks
  const rpr = b.required_pull_request_reviews
  return (
    isObject(rsc) &&
    (hasExactKeys(rsc, ['strict', 'contexts']) ||
      (hasExactKeys(rsc, ['strict', 'contexts', 'checks']) && rsc.contexts?.length === 0 &&
       Array.isArray(rsc.checks) && rsc.checks.length > 0 && rsc.checks.every(c =>
         isObject(c) && checkName(c.context) && (hasExactKeys(c, ['context']) ||
           (hasExactKeys(c, ['context', 'app_id']) && validApp(c.app_id)))))) &&
    rsc.strict === false &&
    Array.isArray(rsc.contexts) &&
    rsc.contexts.every((c) => typeof c === 'string' && c !== '') &&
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
  return Object.hasOwn(body, 'required_status_checks') &&
    (body.required_status_checks?.contexts ?? []).every(checkName) &&
    [...CARRIED, 'required_signatures'].every(key =>
    !Object.hasOwn(body, key) || typeof body[key]?.enabled === 'boolean') &&
    (!reviews || (reviews.required_approving_review_count >= 0 &&
      REVIEW_KEYS.slice(1).every(key => !Object.hasOwn(reviews, key) || typeof reviews[key] === 'boolean'))) &&
    (body.required_status_checks?.checks ?? []).every(c => checkName(c.context) && (c.app_id == null || validApp(c.app_id)))
}

function readableLocalRule(body) {
  if (!['allow_force_pushes', 'allow_deletions', 'enforce_admins'].every(key => typeof body?.[key]?.enabled === 'boolean')) return false
  const reviews = body.required_pull_request_reviews
  if (reviews != null && !Number.isInteger(reviews.required_approving_review_count)) return false
  const checks = body.required_status_checks
  if (checks == null) return true
  const named = name => typeof name === 'string' && name.length > 0
  return typeof checks.strict === 'boolean' &&
    (Array.isArray(checks.contexts) || Array.isArray(checks.checks)) &&
    (checks.contexts === undefined || (Array.isArray(checks.contexts) && checks.contexts.every(named))) &&
    (checks.checks === undefined || (Array.isArray(checks.checks) && checks.checks.every(c => named(c?.context))))
}

export function classifyProtection({ code, stdout, stderr }, local = false, verified = false, apply = false) {
  if (code === 0) {
    const body = JSON.parse(stdout)
    if (local && (!readableLocalRule(body) || (apply && !readableApplyRule(body)))) return { kind: 'error', message: 'incomplete protection rule' }
    const reviews = body.required_pull_request_reviews
    if (verified && !Object.hasOwn(body, 'required_status_checks')) return { kind: 'error', message: 'missing status check settings' }
    if (verified && reviews && ['require_code_owner_reviews', 'require_last_push_approval'].some(
      key => typeof reviews[key] !== 'boolean')) return { kind: 'error', message: 'incomplete review settings' }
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

export function hasPipelineLabels(names) {
  return names.includes('in-progress') && names.includes('needs-human')
}

// ---------------------------------------------------------------------------
const VERDICT_CHECKS = ['orchestrai/review']

const BLOCKED_REASON = 'branch protection is not available on the current plan'

// Decides for both Check and Apply: one rule, so Check can never call a repo
// set up while Apply would still change it. One deliberate exception: Check does
// not count missing flow labels as a gap, because a repo that is not set up is
// closed to writes (decide.mjs), and the labels come with the first Apply (#651).
export function planChanges(facts) {
  const { protection } = facts
  const local = facts.profile === 'local'
  // An existing rule may require one gate that covers several observed jobs.
  const source = local && protection?.kind === 'present' ? protection.requiredChecks : facts.ciChecks
  const checks = local ? (Array.isArray(source) ? source : []).filter(n => !VERDICT_CHECKS.includes(n)) : facts.ciChecks
  const ci = checks.length > 0
  const verdicts = !local && facts.pipelineLabels === true
  const layers = ['base', ...(ci ? ['ci'] : []), ...(verdicts ? ['verdicts'] : [])]
  const requiredChecks = [...new Set([...checks, ...(verdicts ? VERDICT_CHECKS : [])])].sort()
  // Only names from PRs older than the deciding one: a name on a newer PR that is
  // still running or a draft has not stopped running, it has not finished yet.
  const notRequired = local ? [] : facts.olderCheckNames.filter((n) => !facts.ciChecks.includes(n)).sort()

  let blocked = protection?.kind === 'unavailable' ? BLOCKED_REASON : null
  if (local && !facts.defaultBranch) blocked = 'unknown default branch'
  if (local && !blocked && protection?.kind !== 'none') {
    const verified = protection?.kind === 'present' && Array.isArray(protection.requiredChecks) &&
      ['prRequired', 'noApprovalNeeded', 'forcePushesOff', 'deletionsOff', 'enforceAdmins', 'strict']
        .every(key => typeof protection[key] === 'boolean')
    if (!verified) blocked = 'could not read protection'
  }
  const needsCi = !local && facts.testFileCount > 0 && !ci

  const changes = []
  if ((!local || !blocked) && (protection.kind === 'none' || protection.kind === 'present')) {
    // No protection reads as every item off.
    const p = protection.kind === 'present' ? protection : null
    const have = p?.requiredChecks ?? []
    if (!p) changes.push('branch protection')
    if (!p || !p.prRequired) changes.push('PR required')
    if (p?.prRequired && !p.noApprovalNeeded) changes.push('no approving review required')
    if (!p || !p.forcePushesOff) changes.push('force pushes off')
    if (!p || !p.deletionsOff) changes.push('deletion off')
    if (!p || !p.enforceAdmins) changes.push('applies to admins')
    if (p?.strict) changes.push('up to date off')
    for (const name of requiredChecks) if (!have.includes(name)) changes.push(`required check: ${name}`)
    for (const name of have) if (!requiredChecks.includes(name)) changes.push(`stop requiring: ${name}`)
  }
  if (!local && !facts.allowAutoMerge) changes.push('auto merge on')
  if (!local && !facts.allowSquashMerge) changes.push('squash merge allowed')

  const flags = []
  if (!local && facts.testFileCount === 0 && !facts.testFilesTruncated) {
    flags.push(ci ? 'no tests, short track off' : 'agent verdicts only, short track off')
  }

  return { blocked, needsCi, changes, requiredChecks, notRequired, layers, flags }
}

export function evaluate(facts) {
  const plan = planChanges(facts)
  const missing = plan.needsCi ? [...plan.changes, 'needs CI first'] : plan.changes
  const base = { missing, flags: plan.flags, layers: plan.layers, notRequired: plan.notRequired }
  if (plan.blocked) return { state: 'blocked', reason: plan.blocked, ...base }
  return { state: missing.length > 0 ? 'not set up' : 'set up', ...base }
}

export function localReadiness(facts, marked) {
  const result = evaluate(facts)
  return !marked && result.state === 'set up'
    ? { ...result, state: 'not set up' } : result
}

const CARRY_OFF = Object.fromEntries([...CARRIED, 'dismiss_stale_reviews'].map((k) => [k, false]))
export function buildWrites(target, facts) {
  const plan = planChanges({ ...facts, profile: 'local' })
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
        ? { strict: false, contexts: [], checks }
        : { strict: false, contexts: plan.requiredChecks },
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
export function confirmToken(target, ops, profile) {
  const body = { repo: target.repo, branch: target.branch, ops, ...profile }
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

function completePr(pr) {
  if (!Number.isSafeInteger(pr?.number) || pr.number <= 0 || typeof pr.isDraft !== 'boolean' ||
      !['OPEN', 'CLOSED', 'MERGED'].includes(pr.state) || typeof pr.headRefName !== 'string' || !pr.headRefName || !Array.isArray(pr.statusCheckRollup)) return false
  return pr.statusCheckRollup.every(item => isStatusContext(item)
    ? typeof item.context === 'string' && item.context.length && typeof item.state === 'string' && item.state.length
    : typeof item.name === 'string' && item.name.length && typeof item.status === 'string' && item.status.length &&
      (item.status !== 'COMPLETED' || (typeof item.conclusion === 'string' && item.conclusion.length)))
}

export function gatherFacts(call, info, requested, { profiles, local = false, verified = false, apply = false } = {}) {
  // The response's own name is the one later calls and writes use.
  const fullName = info.full_name ?? requested
  const branch = encodeURIComponent(info.default_branch)

  const useLocal = local || profiles?.has(fullName.toLowerCase())
  const protection = classifyProtection(call(['api', `repos/${fullName}/branches/${branch}/protection`]), useLocal || verified, verified, apply)
  if (protection.kind === 'error') throw new Error(`branch protection: ${protection.message}`)

  const prs = parseOk(
    call(['pr', 'list', '--repo', fullName, '--state', 'all', '--limit', '10', '--json', 'number,isDraft,state,headRefName,statusCheckRollup']),
    'pull requests'
  )

  if (verified && (!Array.isArray(prs) || !prs.every(completePr))) throw new Error('incomplete pull requests')

  const treeRes = call(['api', `repos/${fullName}/git/trees/${branch}?recursive=1`])
  let testFileCount = 0
  let testFilesTruncated = false
  let treePaths = []
  if (treeRes.code === 0) {
    const tree = JSON.parse(treeRes.stdout)
    if (verified && (tree.truncated !== false || !Array.isArray(tree.tree) ||
        !tree.tree.every(item => typeof item?.path === 'string' && item.path.length && ['blob', 'tree', 'commit'].includes(item.type)))) {
      throw new Error('incomplete file tree')
    }
    treePaths = (tree.tree ?? []).filter((t) => t.type === 'blob').map((t) => t.path)
    testFileCount = countTestFiles(treePaths)
    testFilesTruncated = tree.truncated === true
  } else if (verified || parseError(treeRes).status !== 409) {
    // 409 is an empty repo, which has no files to count.
    throw new Error(`file tree: ${parseError(treeRes).message}`)
  }

  const labelPages = parseOk(
    call(['api', '--paginate', '--slurp', `repos/${fullName}/labels?per_page=100`]),
    'labels'
  )

  if (verified && (!Array.isArray(labelPages) || !labelPages.length || !labelPages.every(page =>
    Array.isArray(page) && page.every(label => typeof label?.name === 'string' && label.name.length)))) {
    throw new Error('incomplete labels')
  }
  const labels = labelPages.flat()

  // A truncated listing cannot prove the file is there, so it does not count.
  const ciFileOnDefault = !testFilesTruncated && treePaths.includes(CI_FILE)
  const deciding = newestChecks(prs, ciFileOnDefault)
  const older = deciding.pr === null ? [] : prs.filter((p) => p.number < deciding.pr)

  return {
    fullName,
    ...(useLocal ? { profile: 'local' } : {}),
    defaultBranch: info.default_branch,
    visibility: info.private ? 'private' : 'public',
    allowAutoMerge: info.allow_auto_merge === true,
    allowSquashMerge: info.allow_squash_merge === true,
    protection,
    prCount: prs.length,
    prCheckNames: prCheckNames(prs),
    olderCheckNames: prCheckNames(older),
    ciChecks: deciding.names,
    decidingPr: deciding.pr,
    testFileCount,
    testFilesTruncated,
    treePaths,
    pipelineLabels: hasPipelineLabels(labels.map((l) => l.name)),
  }
}

export function collect(run, state) {
  const call = guarded(run)
  requireGh(call)

  const login = parseOk(call(['api', 'user']), 'user').login
  const pages = parseOk(
    call(['api', '--paginate', '--slurp', 'user/repos?affiliation=owner&per_page=100']),
    'repo list'
  )
  const repos = selectRepos(pages.flat(), login)

  const profiles = state ? readLocalRepos(state) : new Set()
  const entries = repos.map((r) => {
    try {
      const facts = gatherFacts(call, readRepo(call, r.full_name), r.full_name, { local: true })
      const marked = profiles.has(facts.fullName.toLowerCase())
      return { repo: r.full_name, facts, marked, result: localReadiness(facts, marked) }
    } catch (err) {
      return { repo: r.full_name, marked: profiles.has(r.full_name.toLowerCase()), error: err.message }
    }
  })
  return { login, entries }
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

const PROTECTION_LABELS = {
  present: 'present',
  none: 'none',
  unavailable: 'not available on the current plan',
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
      lines.push(`  machine mark: ${e.marked ? 'present' : 'missing'}`)
      continue
    }
    const { facts, result } = e
    lines.push(`${e.repo}: ${result.state}`)
    lines.push(`  machine mark: ${e.marked ? 'present' : 'missing'}`)
    lines.push(`  visibility: ${facts.visibility}`)
    lines.push(`  protection: ${PROTECTION_LABELS[facts.protection.kind]}`)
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
    if (result.notRequired?.length > 0) lines.push(`  not required: no longer runs: ${result.notRequired.join(', ')}`)
    const names = facts.prCheckNames.length > 0 ? facts.prCheckNames.join(', ') : 'none'
    lines.push(`  PR checks (${facts.prCount} PR${facts.prCount === 1 ? '' : 's'} read): ${names}`)
    lines.push(`  test files: ${facts.testFilesTruncated ? 'at least ' : ''}${facts.testFileCount}`)
    for (const flag of result.flags) lines.push(`  flag: ${flag}`)
  }
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

const NAME_PART = /^[A-Za-z0-9_.-]+$/
const validPart = (p) => NAME_PART.test(p) && !p.startsWith('-') && !p.startsWith('.')

const USAGE = 'usage: repo-guard.mjs apply <repo> [--local] [--confirm <token>]'

function parseApplyArgs(argv) {
  let local = false
  let confirm = null
  const repos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--local' && !local) {
      local = true
    } else if (a === '--confirm') {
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

function planText(target, plan, ops, token, profile) {
  const lines = [`${target.repo}: not set up (default branch ${target.branch})`]
  if (profile.pendingMark) lines.push('mark this machine for the local profile')
  if (plan.changes.length > 0) {
    lines.push('changes:')
    for (const c of plan.changes) lines.push(`  ${c}`)
  }
  lines.push(`required checks after apply: ${plan.requiredChecks.length > 0 ? plan.requiredChecks.join(', ') : 'none'}`)
  if (plan.notRequired.length > 0) lines.push(`not required: no longer runs: ${plan.notRequired.join(', ')}`)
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
export function runApply(run, argv, state) {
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
  let facts, marked
  try {
    const info = readRepo(call, requested)
    if (info.owner?.type !== 'User') return refusal(`${requested} is owned by an organization or an unknown owner type, not a user`)
    if (info.owner?.login?.toLowerCase() !== login.toLowerCase()) return refusal(`the repo owner is ${info.owner?.login}, not ${login}`)
    if (typeof info.archived !== 'boolean') return refusal('unknown archive state')
    if (info.archived === true) return refusal(`${requested} is archived`)
    if (info.full_name?.toLowerCase() !== requested.toLowerCase()) return refusal('repo name does not match the request')
    if (typeof info.default_branch !== 'string' || !info.default_branch.trim()) return refusal('unknown default branch')
    let profiles
    try {
      profiles = readLocalRepos(state)
    } catch (err) {
      return readFailure(`local profile list: ${err.message}`)
    }
    facts = gatherFacts(call, info, requested, { profiles, local: true, apply: true })
    marked = profiles.has(facts.fullName.toLowerCase())
  } catch (err) {
    return readFailure(err.message)
  }

  const profile = { profile: 'local', pendingMark: !marked }
  const target = { repo: facts.fullName, branch: facts.defaultBranch }
  const plan = planChanges(facts)
  if (plan.blocked) return refusal(`${target.repo} is blocked: ${plan.blocked}`)
  const ops = buildWrites(target, facts)
  if (ops.length === 0 && !profile?.pendingMark) {
    if (profile && args.confirm !== null) return { code: 2, text: 'plan changed since it was shown, nothing written\n' }
    return { code: 0, text: `${target.repo}: set up, nothing to change\n` }
  }
  const signed = signedCommitsRefusal(target, facts, ops)
  if (signed) return signed
  const token = confirmToken(target, ops, { ...profile, protection: facts.protection })
  if (args.confirm === null) return { code: 0, text: planText(target, plan, ops, token, profile) }
  if (args.confirm !== token) return { code: 2, text: 'plan changed since it was shown, nothing written\n' }

  const lines = []
  if (profile?.pendingMark) {
    try {
      addLocalRepo(state, facts.fullName)
      lines.push('marked this machine for the local profile')
    } catch (err) {
      return { code: 1, text: `could not save local mark: ${err.message}\n` }
    }
  }
  const failed = writeOps(writeGuarded(run, target), ops, lines)
  if (failed && profile) lines.push('local mark remains; retry with plain Apply')
  return rereadAndReport(call, login, target, lines, failed, state, plan.requiredChecks, facts.protection.providers)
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
function rereadAndReport(call, login, target, lines, failed, state, requiredChecks, providers = []) {
  try {
    const after = gatherFacts(call, readRepo(call, target.repo), target.repo, { local: !!state, apply: true })
    if (state) {
      if (!readLocalRepos(state).has(after.fullName.toLowerCase())) throw new Error('local mark is missing')
    }
    if (!failed && (requiredChecks.some(name => !after.protection.requiredChecks?.includes(name)) ||
      providers.some(({ context, app_id }) => requiredChecks.includes(context) && app_id !== undefined &&
        !after.protection.providers?.some(c => c.context === context && c.app_id === app_id)))) {
      throw new Error('required CI differs from the preview')
    }
    const result = evaluate(after)
    lines.push(render({ login, entries: [{ repo: target.repo, facts: after, marked: true, result }] }).trimEnd())
    return { code: !failed && result.state === 'set up' ? 0 : 1, text: lines.join('\n') + '\n' }
  } catch (err) {
    lines.push(`could not re-read the repo: ${err.message}`)
    return { code: 1, text: lines.join('\n') + '\n' }
  }
}

// ---------------------------------------------------------------------------
// Config dirs (Check, issue #502)
// ---------------------------------------------------------------------------

// Fixed here, not read from .claude-plugin/marketplace.json: the script runs
// from the plugin cache, where that file is not present.
const PLUGIN_KEY = 'orchestrai@orchestrai'
const MARKETPLACE_KEY = 'orchestrai'

// Everything about the disk goes through `local`, so a test can hand in a fake
// home. `read` returns null for a missing file and throws on any other error.
// `isDir` is false only when the path is not there; it throws when the path
// cannot be looked at, or is a link with no target. `real` resolves links.
export function nodeLocal() {
  return {
    home: homedir(),
    envDir: process.env.CLAUDE_CONFIG_DIR || null,
    names: (path) => readdirSync(path),
    isDir: (path) => {
      try {
        return statSync(path).isDirectory()
      } catch (err) {
        if (err.code === 'ENOTDIR') return false
        if (err.code !== 'ENOENT') throw err
        try {
          lstatSync(path)
        } catch {
          return false
        }
        throw new Error('broken link: its target does not exist')
      }
    },
    real: (path) => realpathSync(path),
    read: (path) => {
      try {
        return readFileSync(path, 'utf8')
      } catch (err) {
        if (err.code === 'ENOENT') return null
        throw err
      }
    },
  }
}

const CONTROL_RUN = /\s*[\x00-\x1f\x7f-\x9f\p{Zl}\p{Zp}]+\s*/gu
const oneLine = (message) => String(message).replace(CONTROL_RUN, ' ').trim()

// A `projects` folder is written by every session. A `plugins` folder is not a
// safe marker: other tools keep `.claude-<something>` dirs with one.
// A candidate that is not there, or has no marker, is skipped. One that cannot
// be looked at (or is a dangling link) is kept with an `error`, so it is
// reported instead of vanishing.
export function findConfigDirs(local) {
  const found = []
  let error = null
  try {
    for (const name of local.names(local.home)) {
      if (name !== '.claude' && !name.startsWith('.claude-')) continue
      const path = resolve(local.home, name)
      try {
        if (local.isDir(path) && local.isDir(join(path, 'projects'))) found.push({ path, fromEnv: false })
      } catch (err) {
        found.push({ path, fromEnv: false, error: oneLine(err.message) })
      }
    }
  } catch (err) {
    error = oneLine(err.message)
  }
  if (local.envDir) found.push({ path: resolve(local.envDir), fromEnv: true })
  found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  // Two names for one dir (a link) are one dir; the first name in sort order is
  // shown. A path that cannot be resolved keeps its own resolved path as key.
  const real = (path) => {
    try {
      return local.real(path)
    } catch {
      return path
    }
  }
  const seen = new Set()
  const dirs = found.filter(({ path }) => {
    const key = real(path)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return { dirs, error }
}

function readJsonFile(local, dir, file) {
  let data
  try {
    const text = local.read(join(dir, 'plugins', file))
    if (text === null) return undefined
    data = JSON.parse(text)
  } catch (err) {
    throw new Error(`${file}: ${oneLine(err.message)}`)
  }
  return data
}

function readInstalled(local, dir) {
  const file = 'installed_plugins.json'
  const data = readJsonFile(local, dir, file)
  if (data === undefined) return { installed: false, sha: null }
  if (!isObject(data) || !isObject(data.plugins)) throw new Error(`${file}: unexpected shape`)
  const entries = data.plugins[PLUGIN_KEY]
  if (entries === undefined) return { installed: false, sha: null }
  if (!Array.isArray(entries) || !entries.every(isObject)) throw new Error(`${file}: unexpected shape`)
  const user = entries.find((e) => e.scope === 'user')
  if (user === undefined) return { installed: false, sha: null }
  const sha = typeof user.gitCommitSha === 'string' && HEAD_SHA.test(user.gitCommitSha) ? user.gitCommitSha : null
  return { installed: true, sha }
}

function readMarketplace(local, dir) {
  const file = 'known_marketplaces.json'
  const data = readJsonFile(local, dir, file)
  if (data === undefined) return { autoUpdate: null, repo: null }
  if (!isObject(data)) throw new Error(`${file}: unexpected shape`)
  const entry = isObject(data[MARKETPLACE_KEY]) ? data[MARKETPLACE_KEY] : {}
  const autoUpdate = typeof entry.autoUpdate === 'boolean' ? entry.autoUpdate : null
  const source = isObject(entry.source) ? entry.source : {}
  const parts = source.source === 'github' && typeof source.repo === 'string' ? source.repo.split('/') : []
  const repo = parts.length === 2 && parts.every(validPart) ? parts.join('/') : null
  return { autoUpdate, repo }
}

const BYPASS_MODE = 'bypassPermissions'
const PLAIN_MODE = /^[A-Za-z]{1,32}$/

// The bypass default of one dir, from `<dir>/settings.json` only. Never throws.
// A JSON parse message quotes part of the file, and a settings file can hold
// secrets, so a broken file gets a fixed text. A mode is printed only when it
// is a plain name. `pluginOff` is an explicit `false` for the plugin key.
function readBypass(local, dir) {
  const unknown = (why) => ({ kind: 'unknown', why, pluginOff: false })
  let text
  try {
    text = local.read(join(dir, 'settings.json'))
  } catch (err) {
    return unknown(oneLine(err.message))
  }
  if (text === null) return { kind: 'nofile', pluginOff: false }
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return unknown('not valid JSON')
  }
  if (!isObject(data)) return unknown('unexpected shape')
  if (data.permissions !== undefined && !isObject(data.permissions)) return unknown('unexpected shape')
  const mode = data.permissions?.defaultMode
  if (mode !== undefined && !(typeof mode === 'string' && PLAIN_MODE.test(mode))) return unknown('unexpected shape')
  const pluginOff = isObject(data.enabledPlugins) && data.enabledPlugins[PLUGIN_KEY] === false
  if (mode === BYPASS_MODE) return { kind: 'on', pluginOff }
  return { kind: mode === undefined ? 'off' : 'othermode', mode, pluginOff }
}

// Never throws: the caller prints every dir whatever happens to one of them.
export function collectConfigDirs(run, local) {
  const call = guarded(run)
  const { dirs: found, error } = findConfigDirs(local)
  let failed = error !== null

  // One read per repo; the answer is the same for every dir that names it.
  const newestByRepo = new Map()
  const newestOf = (repo) => {
    if (!newestByRepo.has(repo)) {
      let answer
      try {
        const res = call(['api', `repos/${repo}/commits/HEAD`])
        if (res.code !== 0) throw new Error(parseError(res).message)
        const sha = JSON.parse(res.stdout)?.sha
        if (typeof sha !== 'string' || !HEAD_SHA.test(sha)) throw new Error('the answer has no 40-character commit')
        answer = { sha }
      } catch (err) {
        answer = { error: oneLine(err.message) }
      }
      newestByRepo.set(repo, answer)
    }
    return newestByRepo.get(repo)
  }

  const dirs = found.map(({ path, fromEnv, error: lookError }) => {
    // The name comes from the disk or the environment: one line, whatever it holds.
    const name = oneLine(displayPath(path, local.home))
    try {
      if (lookError !== undefined) throw new Error(lookError)
      if (fromEnv && !local.isDir(path)) throw new Error('not a directory')
      const { installed, sha } = readInstalled(local, path)
      const { autoUpdate, repo } = readMarketplace(local, path)
      let commit = { kind: 'none' }
      if (installed && sha === null) commit = { kind: 'unrecorded' }
      else if (installed && repo === null) commit = { kind: 'nosource' }
      else if (installed) {
        const newest = newestOf(repo)
        if (newest.error !== undefined) {
          failed = true
          commit = { kind: 'unreadable', message: newest.error }
        } else if (newest.sha === sha) {
          commit = { kind: 'current' }
        } else {
          commit = { kind: 'behind', installed: sha.slice(0, 7), newest: newest.sha.slice(0, 7) }
        }
      }
      const bypass = readBypass(local, path)
      if (bypass.kind === 'unknown') failed = true
      return { name, installed, autoUpdate, commit, bypass }
    } catch (err) {
      failed = true
      return { name, error: oneLine(err.message) }
    }
  })
  return { failed, error, dirs }
}

function displayPath(path, home) {
  const base = resolve(home)
  if (path === base) return '~'
  return path.startsWith(base + sep) ? `~${path.slice(base.length)}` : path
}

const COMMIT_FACTS = {
  none: () => 'no installed copy',
  current: () => 'at the newest commit',
  behind: (c) => `not at the newest commit (installed ${c.installed}, newest ${c.newest})`,
  unrecorded: () => 'commit not recorded',
  nosource: () => 'newest commit unknown (no GitHub source recorded)',
  unreadable: (c) => `newest commit unknown (could not read: ${c.message})`,
}

const BYPASS_FACTS = {
  on: () => 'bypass default on',
  off: () => 'bypass default off',
  nofile: () => 'bypass default off (no settings.json)',
  othermode: (b) => `bypass default off (default mode ${b.mode})`,
  unknown: (b) => `bypass default unknown (could not read settings.json: ${b.why})`,
}

const GUARD_GAP = 'the guard would not load here (only the orchestrai@orchestrai copy is read)'
const BYPASS_NOTE =
  "note: only each dir's settings.json is read; a launch flag, alias, --settings or managed settings can still start a session in bypass, and Check gives no warning for those"

// Why the guard would be missing in a dir with bypass on, or null when it is not.
function guardGap(d) {
  if (d.bypass.kind !== 'on') return null
  if (!d.installed) return 'plugin not installed'
  return d.bypass.pluginOff ? 'plugin switched off in settings.json' : null
}

export function renderConfigDirs({ error, dirs }) {
  const lines = []
  if (error !== null) {
    lines.push(`config dirs: could not list the home folder: ${error}`)
  } else {
    const count = (pick) => dirs.filter((d) => d.error === undefined && pick(d)).length
    lines.push(
      `config dirs: ${dirs.length} (${count((d) => d.installed)} with the plugin, ${count((d) => d.autoUpdate === true)} auto update on, ${count((d) => d.commit.kind === 'current')} at the newest commit, ${dirs.filter((d) => d.error !== undefined).length} could not read)`
    )
  }
  for (const d of dirs) {
    if (d.error !== undefined) {
      lines.push(`${d.name}: could not read: ${d.error}`)
      continue
    }
    const auto = d.autoUpdate === null ? 'not recorded' : d.autoUpdate ? 'on' : 'off'
    lines.push(
      `${d.name}: plugin ${d.installed ? 'installed' : 'not installed'}, auto update ${auto}, ${BYPASS_FACTS[d.bypass.kind](d.bypass)}, ${COMMIT_FACTS[d.commit.kind](d.commit)}`
    )
    const gap = guardGap(d)
    if (gap !== null) lines.push(`  warning: bypass default on and ${gap}: ${GUARD_GAP}`)
  }
  if (dirs.some((d) => d.error === undefined)) lines.push(BYPASS_NOTE)
  return lines.join('\n') + '\n'
}

export function main(argv = process.argv.slice(2)) {
  try {
    if (argv.length === 0) {
      let failed = false
      let printed = false
      try {
        const result = collect(ghRunner, machineState())
        process.stdout.write(render(result))
        printed = true
        if (result.entries.some((e) => e.error !== undefined)) failed = true
      } catch (err) {
        process.stderr.write(`repo-guard: ${err.message}\n`)
        failed = true
      }
      // Local reads, so this part runs even when the repo list failed.
      const config = collectConfigDirs(ghRunner, nodeLocal())
      process.stdout.write((printed ? '\n' : '') + renderConfigDirs(config))
      if (failed || config.failed) process.exitCode = 1
    } else if (argv[0] === 'apply') {
      const out = runApply(ghRunner, argv.slice(1), machineState())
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
