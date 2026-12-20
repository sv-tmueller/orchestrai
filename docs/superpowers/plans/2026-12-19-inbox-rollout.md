# Inbox and rollout guidance implementation plan

**Goal** Keep inbox approvals tied to the verified integration branch and
prepare a safe move from next to dev after the compatibility release.

Review base: 4d72e7fc5b56c024ef007609a43a7e081759aa7f

**Spec** [Integration branch design](../specs/2026-12-19-integration-branch-design.md).
Read AGENTS.md, the milestone and Plan 1's Outcome first.

**Execution** After Thomas confirms, one general-purpose developer runs
all three tasks on `plan/inbox-rollout` with superpowers:executing-plans,
Native. No parallel groups. Budget 1 to 3 human hours.

**Architecture** Keep the existing inbox CLI and injected GitHub API.
Translate verified GitHub evidence into Plan 1's `resolveIntegration`
interface. Use the same branch and SHA checks for saving and closing.
Keep the owner rollout procedure separate from both skills.

## Global constraints

- Use built-in Node modules, saved API responses and disposable Git repos.
  Test names below are relative to `.claude/workflows/__tests__/`.
- No live issue reads or writes. No real user profile edits, consumer
  changes, integration, PR, branch deletion or release. Only push this
  plan branch. Keep private details and host logs outside Git.
- Keep this repo's active declaration at next. New setups use dev.

## Done means

- [ ] Preview works without setup. Save requires the reviewed branch and
  tip. Close accepts existing receipts and requires fresh confirmation
  for the exact eligible list on the current verified branch and tip.
- [ ] Both names pass. Bad or changed evidence prevents the affected
  write. Existing identity, discussion, backlog and retry checks remain.
- [ ] Instructions cover coexistence across repos, cutover, restoration
  and owner-approved cleanup. The suite passes. Record fresh and upgrade
  discovery on each host and any unverified checks.

## Review focus

Check for unintended issue closure if a branch changes during pagination.
Check for lost work if rollout targets a moved tip or an existing dev.

## Per-task checks

For Tasks 1 and 2 add tests first, run the focused command and verify the
intended failure. Repeat after implementation. Run `git diff --check` and
`npm test` before each commit. Stage only scoped files, inspect the diff
and run `git diff --cached --check`. Explain why in each commit body.
Push each task with `git push origin plan/inbox-rollout` and record results
in the ledger. Stop after two failed fixes for the same check.

### Task 1. Bind inbox writes to verified integration evidence

**Interfaces** In `.claude/skills/tm-inbox/inbox.mjs` retain
`inbox(command, input, confirm, {cwd, api})`. Add a synchronous
`readIntegration(api, base)` returning `{branch, sha}` or throwing.
Preview returns `integration` as that pair or null with a diagnostic.
Save input must echo the reviewed pair. Close preview and confirmation
return the verified pair. Keep receipt fields name, repoId and items
(number, digest, line) unchanged.

- [ ] In `inbox.test.mjs`, extend fixture, checkout, selection and closure
  helpers for both names. Use real fixture commit IDs for save. Reuse
  `fixtures/integration-branch/evidence.mjs` for invalid candidates and
  declarations. Test both heads, neither, partial API failures, malformed
  pages, wrong commit, truncated tree, symlink, invalid bytes and mismatch.
  Verify preview still lists issues when integration is unavailable.
  Keep identity failures fatal. For each valid name check, for example,

  ```js
  assert.deepEqual(p.integration, { branch, sha })
  assert.throws(() => f.run('save', { ...selection(p), integration: null }))
  assert.deepEqual(close().integration, { branch, sha: integratedSha })
  ```

- [ ] Cover stale tracking refs, a branch outside the verified ancestry,
  changed evidence before append and no leftover lock. Test an old receipt
  with a fresh close preview after migration. Simulate a same-SHA rename
  with matching fixture declarations at the adapter boundary. Require a
  different token and zero writes for the old confirmation. Change the
  head during the final comment read and between two writes. Assert the
  failed and remaining numbers and no extra PATCH. Retain all independent
  assertions including exact lines, changed comments and skipped retries.
- [ ] Run `node --test .claude/workflows/__tests__/{inbox,integration-branch}.test.mjs`.
  Expect missing integration evidence and next-only behavior.
- [ ] After canonical owner and origin checks, list all branches via the
  existing paginated API at `base + '/branches?per_page=100'`. Require
  complete valid rows, unique names and valid commit SHAs. Select only
  exact next and dev names. Pass full ref names and SHAs to
  `resolveIntegration` from `../../tools/integration-branch.mjs`.
  Its reader must verify the pinned Git commit, its root tree and the
  single regular AGENTS.md blob using the Git commits, trees and blobs
  endpoints. Check matching object IDs, complete tree, mode, base64 and
  byte size. Never follow symlinks or read the moving default branch.
  Recheck the selected live ref after reading the pinned evidence.
- [ ] Keep preview read-only. Save on a clean dedicated inbox branch only
  when both reviewed fields match fresh resolution, the matching origin
  tracking ref equals the SHA and that SHA is an ancestor of HEAD. Recheck
  the branch, checkout and integration evidence before local writes. Keep
  the lock, final backlog hash check, no-follow append and cleanup.
- [ ] For close, read the remote backlog at the resolved SHA. Include
  branch and SHA in the token alongside all existing inputs. Repeat the
  full resolution and comparison after discussion reads immediately before
  each PATCH. Preserve current stop-on-failure and fresh-retry behavior.
  Never derive a ref from user input or trust an old confirmation token.
- [ ] In `.claude/skills/tm-inbox/SKILL.md` show the pair before each
  approval. Fetch and verify the selected tip for the isolated worktree.
  Carry the new preview field into save only. Explain preview-only mode,
  receipt compatibility, fresh closure preview and separate yes. Test
  those instructions in the same suite. Repeat checks and commit
  `fix: bind inbox approvals to the verified integration branch`.

### Task 2. Document and rehearse the owner rollout

- [ ] In `orientation-files-text.test.mjs` expect Plan 1 kept and Inbox
  and rollout guidance running with links. Replace setup assertions for
  hardcoded next with dev for new setups and the configured branch for
  closure. Require explicit protection against creating both heads,
  separate owner decisions and verified backups. Keep the existing
  host, guard, approval and milestone PR checks.
- [ ] Run `node --test .claude/workflows/__tests__/orientation-files-text.test.mjs`.
  Expect old stage states and setup wording.
- [ ] Update `AGENTS.md`, `README.md`, `NEW-PROJECT-SETUP.md`,
  `docs/architecture/operating-model.md` and `docs/milestone.md`.
  Keep the exact Local flow bullets for this repo. Use integration branch
  in procedural prose. Show the two literal bullets for new dev setups.
  Explain clean main entry, old instruction conflicts, occupied worktrees,
  restricted clones and manual handling of stale local next. Preserve
  ordinary uses of next and all historical records.
- [ ] Link a new `docs/operations/integration-branch-rollout.md`. Cover
  the compatibility PR and installed host checks first. Specify private
  inventory fields, exact diffs, owner decisions and all hold conditions
  from the design. Include non-destructive local tracking guidance.
  Require a verified bundle restored into an empty repository before any
  removal. For eligible unprotected heads the transaction is

  ```sh
  git push --atomic --force-with-lease=refs/heads/next:"$old" \
    --force-with-lease=refs/heads/dev: origin \
    "$prepared":refs/heads/dev :refs/heads/next
  ```

  Require a reviewed direct child of the recorded tip. Abort if either
  lease fails, atomic push is unavailable or checks change. Never split
  the transaction. Verify new tip, ancestry, absent next, rules and
  unchanged main. Stop the batch on failure. Document owner-approved
  recovery without overwriting subsequent work.
- [ ] Include a separate post-release checklist. Recompute plan/* tips
  reachable from both branches. Exclude protected, active, unknown,
  PR-related or changed refs and every other namespace. Keep GitHub
  automatic deletion off. Require exact-list approval, recoverable private
  bundles, fresh checks, exact leases and verification. Retain local work.
- [ ] Rehearse the documented commands against disposable bare remotes.
  Verify successful migration and bundle recovery, rejection of a moved
  next or existing dev without partial updates, and rejection of a changed
  cleanup tip. Record results. Repeat checks and commit
  `docs: guide integration branch migration and released plan cleanup`.

### Task 3. Check both host installations

- [ ] Record Task 2 SHA, plugin tree, marketplace blob, current main and
  CLI versions. Follow the [previous discovery trials](2026-12-19-docs-release-checks.md#trial-results)
  with new disposable homes, config paths and local marketplaces. No
  credential copies or changes to installed user plugins.
- [ ] Run fresh install and upgrade from main separately for Claude Code
  and Codex. Use a disposable Git-backed marketplace for Codex upgrade.
  Restart discovery and check five unique skills and no retired roles.
  Both versions already have five skills. Verify the exact candidate
  payload, new helper and inbox import on each installed copy. Run each
  installed resolver against disposable next and dev origins and test
  inbox through injected fixtures. No live inbox commands.
- [ ] Record the four results, commands, rehearsal evidence, limits and
  outstanding owner gates under Trial results in this plan. Keep discovery
  separate from authenticated model behavior. Report blocked checks.
  Repeat full checks and commit `docs: record integration compatibility trials`.
  Stop after the ledger entry.

## Trial results

### Candidate

- Task 2 commit `e528e8f777205d8dde9148a5499e8d0fd7b6eeaf`
- Plugin tree `037e1a35c30c7f7aff275e8bb135d7de49e61eb8`
- Marketplace blob `dcda1c35b31313c8797479f659cb7b485859f585`
- Released baseline, verified with `git ls-remote --heads origin refs/heads/main`,
  `338fa51830b152a29fdb709d2fee458f69e60191`
- Claude Code `2.1.353` and Codex CLI `0.179.0`

### Installation and discovery

Each trial used a new home, host config directories and a disposable local
marketplace. Both upgrades started at the verified released baseline.
Only the disposable marketplace moved to the candidate.

| Trial | Commands and results |
| --- | --- |
| Claude fresh | Ran `claude plugin marketplace add <local-path>`, `claude plugin install orchestrai@orchestrai`, `claude plugin list --json` and `claude plugin details orchestrai@orchestrai`. A new `claude --print --verbose --output-format stream-json` process discovered five skills. Installed version `e528e8f77720`. |
| Claude upgrade | Installed and discovered the five baseline skills at `338fa51830b1`. Advanced the local marketplace checkout and ran `claude plugin marketplace update orchestrai` and `claude plugin update orchestrai@orchestrai`. Restarted discovery and verified version `e528e8f77720` and five skills. |
| Codex fresh | Ran `codex plugin marketplace add <local-path>`, `codex plugin add orchestrai@orchestrai` and `codex plugin list --marketplace orchestrai --json`. A new `codex app-server` process returned five skills in `skills/list` with `forceReload`. Installed version label `local`. |
| Codex upgrade | Routed the trial URL to a bare local Git repository with an isolated Git URL rewrite. Ran `codex plugin marketplace add <trial-git-url> --ref main --json` and `codex plugin add orchestrai@orchestrai`. App server discovery found five baseline skills. Advanced the disposable ref and ran `codex plugin marketplace upgrade orchestrai --json`. New discovery returned five skills and the Git snapshot recorded the exact candidate SHA. |

All four discovered `tm-advisor`, `tm-grill-me`, `tm-inbox`,
`tm-repo-guard` and `tm-security-audit` once under `orchestrai`.
The installed payloads contained no retired role files, and Claude startup
listed no OrchestrAI agents. All 71 installed files matched the candidate
plugin tree, including file bytes and executable modes.

Ran `node --test` on copies of `integration-branch.test.mjs` and
`inbox.test.mjs` against each installed copy. The harness linked the
installed modules and invoked the resolver CLI via its installed absolute
path. This exercised the new helper against disposable `next` and `dev`
origins and imported the inbox with injected API fixtures. All four passed
98 of 98 checks, including invalid evidence, stale approvals and changes
during closure. The repository suite passed 3,007 tests.

Claude initialized discovery and then reported no login. Codex discovery
used the app server without model requests. Authenticated advisor and
inbox model behavior and live GitHub inbox operations remain unverified.

### Rollout rehearsal

Ran the runbook backup, cutover and cleanup commands with disposable Git
repositories and a bare remote. Restored the bundle into an empty bare
repo, verified the exact old tip and ran `git fsck --full`. A successful
atomic push created `dev` at the prepared child and removed `next`.
Verified ancestry and unchanged `main`.

A moved `next` stopped at preflight. The atomic transaction itself also
rejected that stale lease without creating `dev`. A preexisting `dev`
stopped at preflight both at a different tip and at the prepared SHA.
At a different tip the atomic transaction also rejected the empty lease
without removing `next`. The preflight covers the identical-tip case
because Git can omit a no-op ref update and its lease check. The runbook
requires coordinating concurrent writers to address the remaining race.
A changed plan tip rejected the cleanup lease and kept its newer commit.
The rehearsal used local Git and did not verify GitHub protection or
rulesets on live repositories.

Thomas's trial and keep decision, authorization to integrate, checks on the
release candidate and required CI, and approval of the milestone merge
remain pending. Recheck affected installations if review changes the
plugin tree or marketplace. Production plugin updates, each live cutover
and any exact list of remote plan refs to delete require separate approval.

## Finish

One reviewer checks Review base..HEAD under AGENTS.md. Repeat affected
trials if the plugin tree or marketplace changes. The lead commits Outcome
with rulings, deferred minors and unverified checks before ledger cleanup.
Push and keep the plan branch. Wait for Thomas's trial and release decision.
Live migration and cleanup each require separate, explicit approval.

## Outcome

Inbox save and close verify the selected integration branch and commit.
Existing receipts remain usable with a fresh closure preview. Setup and
rollout guidance cover both names. OrchestrAI remains on next.

The review of 4d72e7f..d711a28 found one issue. A second integration
head could appear during the last AGENTS.md read. The fixture recorded
an attempted closure before the fix and zero after it. Commit 504aac2
rechecks both heads. No deferred findings.

Repeated all four trials above against 504aac2, plugin tree
`965528348f6a229d83f6da20034b0c23535aeb39`. Fresh installations and
upgrades from 338fa51 on Claude Code and Codex each discovered the five
skills and matched all 71 files. Direct execution of each installation's
inbox and resolver test files passed 99 of 99 checks. The full repository
suite passed 3,008 tests.

Two rulings apply. Coordinate writers and check dev is absent immediately
before migration because Git can skip a lease on an identical tip.
Use real installed paths for the resolver CLI because invoking a symlink
in the initial harness could skip the entry point.

Authenticated model behavior, real inbox operations and live branch
migration remain unverified. Only disposable repositories and isolated
host profiles were used for trials. Thomas's keep decision, integration,
release, installed plugin updates, live cutovers and cleanup approvals
remain separate.
