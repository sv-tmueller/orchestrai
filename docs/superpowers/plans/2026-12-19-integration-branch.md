# Integration branch discovery and advisor implementation plan

**Goal** Let Thomas start from clean main on either host. Discover whether
this repository uses next or dev and preserve work when the answer is unclear.

Review base: d24bd935d3e653d8412492692a4e4cd090a816c2

**Spec** [Integration branch design](../specs/2026-12-19-integration-branch-design.md),
section 1 and the release evidence rule under Cleanup. Read AGENTS.md.

**Execution** After Thomas confirms, one general-purpose developer runs
both tasks on `plan/integration-branch` with superpowers:executing-plans,
Native. No parallel groups. Budget 1 to 3 human hours.

**Architecture** A read-only Node module validates remote evidence. Its Git
CLI reports facts. The advisor skill owns checkout decisions and commands.
Plan 2 supplies the GitHub API adapter for inbox.

## Approach

- Pays with: replace the advisor's hardcoded next discovery and remote
  existence checks with the resolver's validated result.
- Use only Node built-ins. Test under `.claude/workflows/__tests__/` with
  temporary repositories and local bare origins. Never touch live refs in
  tests. Keep the existing test runner and under-200-line advisor cap.

## Done means

- [ ] One matching branch and declaration resolve for next and dev.
  Missing, contradictory or stale evidence cannot authorize checkout.
- [ ] Both clean-main paths reach the allowed tip. Existing checkout and
  approval safeguards hold. A stale local next receives manual guidance.
- [ ] A release remains recognizable without remote plan refs. Ambiguous
  evidence prompts Thomas. The milestone and full suite reflect Plan 1.

## Not now

Leave inbox commands and receipts, general guidance, install checks and
the cleanup runbook to Plan 2. No branch migration, live cleanup, host
updates, PR, integration or release. Keep this repo configured for next.

## Review focus

Check for lost ignored files when switching then fast-forwarding.
Check that stale refs cannot move an ahead or occupied branch.

## Per-task checks

Run the named tests red first and verify the reason. Repeat after the
change. Run `git diff --check` and `npm test` before each commit. Stage
only scoped paths, inspect the staged diff and run `git diff --cached --check`.
Explain why in each commit body. Push each task with
`git push origin plan/integration-branch`. Record results in the ledger.
Stop after two failed fixes for the same check.

### Task 1. Resolve a single declared integration branch

**Interfaces** Create `.claude/tools/integration-branch.mjs`. Export
synchronous `resolveIntegration(heads, readAgents)` returning
`{branch, sha}` or throwing. The complete candidate list contains
`{ref, sha}` rows with full ref names. `readAgents(sha)` returns
`{mode, bytes}` for root AGENTS.md at that commit. Modes are Git strings
and bytes are a Buffer. Callers must fail incomplete listings. Export
`resolveGit(cwd)` returning the same pair plus `mainSha`. Direct CLI
invocation at the target root prints one JSON result or exits nonzero
with a short diagnostic on stderr. Importing it performs no I/O.

- [ ] Add `integration-branch.test.mjs`. Share the evidence cases with
  Plan 2 through a fixture module under `fixtures/integration-branch/`.
  For each name assert the returned pair, exact SHA read and LF and CRLF
  support. Example inside the name loop,

  ```js
  const sha = 'a'.repeat(40)
  const head = { ref: 'refs/heads/' + branch, sha }
  const bytes = Buffer.from(['## Local flow', '', '- Flow: local',
    '- Integration branch: ' + branch, ''].join('\r\n'))
  const read = id => {
    assert.equal(id, sha)
    return { mode: '100644', bytes }
  }
  assert.deepEqual(resolveIntegration([head], read), { branch, sha })
  assert.throws(() => resolveIntegration([], read))
  assert.throws(() => resolveIntegration([head, head], read))
  ```

- [ ] Cover both heads even at the same SHA, wrong ref or SHA, unreadable
  content, symlink, invalid UTF-8, missing or repeated section or markers,
  wrong branch, unknown values and examples outside the section or inside
  fences. Use exact standalone bullets under one level-two Local flow
  heading. Ignore ordinary prose. Reject markup as a branch value.
- [ ] Exercise the CLI in disposable clones. Test both successful names,
  deleted remote next with stale tracking refs, a moved tip since fetch,
  missing main, failed listing and conflicting origin destinations.
  Record HEAD, status and refs before and after the resolver. Require
  unchanged snapshots and empty stdout on error.
- [ ] Run `node --test .claude/workflows/__tests__/integration-branch.test.mjs`.
  Confirm the new module is missing. Once importable, observe behavioral
  failures before filling in validation.
- [ ] Implement the interfaces. Require a single unambiguous fetch and
  push destination for origin. Use Git argument arrays, no shell. List
  exactly refs/heads/main, refs/heads/next and refs/heads/dev via
  `git ls-remote --heads origin`. Parse complete unique rows and validate
  full commit IDs. Compare main and the sole candidate with the refreshed
  remote-tracking commits. Read the pinned tree entry with `git ls-tree`
  and its blob with `git cat-file`. Only regular modes 100644 and 100755
  qualify. Never read instructions from the working tree as remote proof.
  The caller fetches first. Do not fetch or switch in the resolver.
- [ ] Repeat checks and commit `feat: resolve the declared integration branch`.

### Task 2. Follow the verified branch and recognize a released milestone

- [ ] In `light-flow-text.test.mjs` replace branch-specific expectations
  with assertions for the resolver invocation, fetch, target instructions,
  safe checkout paths, release ancestry and ambiguity stops. Preserve
  approval, resume, no-side-effect, ignored-file and line-cap coverage.
  In `orientation-files-text.test.mjs` replace the retired milestone list
  with the exact two stages below. Run
  `node --test .claude/workflows/__tests__/{light-flow-text,orientation-files-text}.test.mjs`.
  Expect hardcoded next and the prior milestone to fail.
- [ ] Extend the disposable Git tests in `integration-branch.test.mjs`.
  Exercise the actual commands specified in the skill for each name.
  Verify main's local SHA stays unchanged. Test tracking creation, equal
  and behind tips from main, and fast-forward from the integration branch.
  Reproduce ignored-file collisions at switch and merge. Assert original
  bytes survive. Check refusal instructions for dirty, detached, unrelated,
  ahead, diverged, conflicting rules, failed fetch, occupied worktree and
  stale local next. Keep plan checkouts in place. Distinguish tests of
  Git commands and instruction text from authenticated host trials.
- [ ] Edit `.claude/skills/tm-advisor/SKILL.md`. Check current rules and
  worktree safety first. Fetch origin heads into remote-tracking refs only,
  including both candidate names through a wildcard refspec so an absent
  name cannot fail a valid fetch. Run
  `node "${CLAUDE_SKILL_DIR}/../../tools/integration-branch.mjs"`
  or the trusted installed plugin's absolute equivalent. Stop on errors.
  Use only validated next or dev in commands. Read local and pinned target
  instructions before switching. Give manual guidance on conflict.
- [ ] Compare ancestry and worktree use before any move. Recheck the
  observed tips before acting. From permitted clean main use
  `git switch --no-overwrite-ignore` with explicit tracking creation if
  missing. For a behind branch reached from main or already current, use
  `git merge --ff-only --no-overwrite-ignore` with the verified SHA.
  Stop on failure. Re-read applicable instructions after switching and
  updating. Use the resolved branch for new plans, keep and PR guidance.
- [ ] Test release history in a fresh clone after a two-parent milestone
  merge, deletion of the disposable plan ref and a later backlog commit.
  Assert the second parent equals the released tip. Verify the final
  named plan's Outcome commit is absent from parent one, present in parent
  two and that parent two is reachable from integration. Match the milestone
  file and require a unique qualifying merge on origin/main's first-parent
  history. Describe this procedure in the skill. Assert it asks Thomas on
  missing, shallow or ambiguous evidence. Keep unconfirmed decisions open.
- [ ] Replace `docs/milestone.md` with the new goal of safe entry from main
  and staged migration to dev. Include Done means for both names, inbox
  evidence, rollout and cleanup approvals. Link this plan as
  `Integration branch and advisor (running)` and list
  `Inbox and rollout guidance (planned)`. Preserve prior plans in Git.
- [ ] Run both focused commands and the full checks. Commit
  `feat: guide local work on the verified integration branch`.
  Stop after the ledger entry.

## Finish

One reviewer checks Review base..HEAD under AGENTS.md. The lead records
Outcome, rulings, deferred minors, verification and untested host behavior
before ledger cleanup. Push and keep the branch for Thomas's trial.

## Outcome

The read-only resolver checks the live origin heads against refreshed
tracking commits and validates the root AGENTS.md at the integration SHA.
The advisor uses that evidence for next or dev and checks release history
even after plan branch removal. OrchestrAI still uses next.

Review of d24bd93..7df13dd found one problem. Commit ef23e8a lets a
current plan resume while another worktree holds the integration branch.
The Unsafe checkout assertion failed before the fix and passed afterward.
The occupied worktree still blocks a switch into that branch.

All 2,968 tests passed. Disposable Git repositories covered both names,
tracking creation, fast-forwards, ignored-file collisions, stale evidence
and a fresh clone after plan ref removal and a later backlog commit.
Saved instructions from nine repositories passed with next and with a
simulated dev declaration. Checkout decisions that depend on the host
were checked as instructions. Authenticated host trials remain unverified.

No scope rulings. One deferred limitation is in docs/later.md. In a clone
restricted to fetching main, Git can reject tracking creation. The advisor
stops and leaves the fetch configuration alone. No live branch migration,
cleanup or plugin update took place. Thomas's keep decision is pending.
