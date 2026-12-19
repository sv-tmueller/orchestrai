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

## Finish

One reviewer checks Review base..HEAD under AGENTS.md. Repeat affected
trials if the plugin tree or marketplace changes. The lead commits Outcome
with rulings, deferred minors and unverified checks before ledger cleanup.
Push and keep the plan branch. Wait for Thomas's trial and release decision.
Live migration and cleanup each require separate, explicit approval.
