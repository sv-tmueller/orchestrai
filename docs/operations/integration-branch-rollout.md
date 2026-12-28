# Integration branch rollout

> **Historical.** See the [current operating model](../architecture/operating-model.md).

## Release compatibility first

Release support for both branch names through one checked milestone PR
from `next` to `main` with a merge commit. Verify the installed release on
Claude Code and Codex supports both names, including fresh and upgraded
copies. Keep existing repositories on their configured branch until their
individual cutovers. New projects use `dev`. Each repository has one
integration head. The skills leave migration and cleanup to the owner.

## Inventory and approval

Keep a private inventory for OrchestrAI and the eight consumers. Record the
canonical identity, owner and repository ID, matching fetch and push
destinations, default branch, branch names and exact tips, branch protections
and rulesets, open PR heads and bases, active worktrees and machines,
remote consumers, CI filters and active workflow instructions. Record exact
per-repo diffs, prepared commits, checks, backup paths and verification,
owner decisions, migration status or hold reason, and manual follow-up.

Hold a repository for unknowns or conflicts, a default branch other than
`main`, missing or ambiguous integration evidence, an existing `dev`,
protected heads, affected PRs, in-use checkouts or consumers, incompatible
CI filters or instructions, or failed checks. Leave dirty worktrees
untouched. If a target is already on `dev`, verify and record its state.
Keep default branches, visibility and protections as configured.

Prepare one reviewed direct child of the recorded `next` tip. Update only
integration branch references in active workflow instructions, including
the declaration. Preserve other uses of the word next and existing project
checks. Run applicable checks. Have the owner approve each live cutover and
its exact commit. Compatibility release approval is separate.

## Back up and cut over one repository

Use an isolated checkout with the verified origin. Record `old` as the
approved `next` SHA, `prepared` as the reviewed child and `main_tip` as
the recorded `main` SHA. Refresh and verify `origin/next` equals `old`.
Use a new private backup path in `bundle` and an empty disposable directory
in `restore_dir`. Verify the bundle by restoring it in the empty repository
before any removal. Run the steps in order and stop on failure.

```sh
test "$(git rev-parse --verify refs/remotes/origin/next)" = "$old" &&
git bundle create "$bundle" refs/remotes/origin/next &&
git init --bare "$restore_dir" &&
git -C "$restore_dir" fetch "$bundle" \
  refs/remotes/origin/next:refs/heads/restored-next &&
test "$(git -C "$restore_dir" rev-parse refs/heads/restored-next)" = "$old" &&
git -C "$restore_dir" fsck --full
```

Recheck the inventory holds and make sure no other actor is changing these
refs during cutover. Immediately before pushing, require the recorded
`next` and `main` tips and absent `dev`. If `dev` already exists, stop,
even when it equals the prepared commit. Git can skip a no-op ref update
and its lease check. A concurrent creation at the prepared tip between the
preflight and push can still escape the lease. Hold when concurrent writers
cannot be coordinated.

```sh
(
  set -e
  test "$(git rev-list --parents -n 1 "$prepared")" = "$prepared $old"
  heads=$(git ls-remote --heads origin refs/heads/main refs/heads/next refs/heads/dev)
  expected=$(printf '%s\trefs/heads/main\n%s\trefs/heads/next\n' "$main_tip" "$old")
  test "$heads" = "$expected"
  git push --atomic --force-with-lease=refs/heads/next:"$old" \
    --force-with-lease=refs/heads/dev: origin \
    "$prepared":refs/heads/dev :refs/heads/next
)
```

Abort on any changed check, failed lease or lack of atomic support. Never
split the transaction. Re-read the remote and verify `dev` equals
`prepared`, `next` is absent, `main` equals `main_tip` and `old` is
an ancestor of `dev`. Check the expected rules and record the result.
Stop the batch on any failure and keep the backup.

## Recover and update local tracking

Inspect the remote before any recovery and get separate owner approval.
If `next` is missing, verify the restored SHA and check for subsequent
work or active use before restoring from the bundle. If `dev` is present,
hold automation while the owner decides how to return to a single head.
When `dev` is unchanged at the prepared SHA and eligible for removal,
the owner may approve an atomic reverse transaction with exact leases for
that SHA and absent `next`. Recheck both refs immediately before pushing.
If both heads are absent, restore the verified original SHA using an empty
lease on `refs/heads/next` after a fresh absence check. Preserve all
subsequent commits. Verify the resulting tips, ancestry, rules and main.
Use the same restoration check for a deleted plan ref and restore only
an approved missing ref.

With the owner's permission, fetch `dev` and verify the fetched SHA.
Create local tracking at that verified tip if absent. For an existing
local `dev`, require a clean checkout and exact ancestry before a
fast-forward. Leave any ahead, diverged or occupied checkout alone. A
main-only fetch configuration can block tracking. Report it and let the
owner choose a suitable checkout. Keep stale local `next` and all local
worktrees for manual handling. Record which machines need attention.
Verify advisor and inbox read-only discovery in each target and carry
the changed instructions to main through its own checked milestone PR.

## Clean up released plan branches

1. Keep GitHub automatic deletion off. Verify the two-parent release merge
   on current remote main. Use its second parent as the released
   integration tip, reachable from the current integration branch.
   Match the release to the milestone file and the final named plan's
   Outcome commit. The integration parent contains that Outcome and the
   previous main parent lacked it. Hold shallow, ambiguous or missing
   history and ask the owner.
2. Recompute the remote `plan/*` tips reachable from both current
   `main` and the verified integration branch. Hold protected refs, open
   PR heads and bases, active plans or worktrees, unknown ownership,
   changed tips and any ref needed to resume work. Exclude every other
   namespace and any integration-only work. Use ancestry to establish
   release eligibility.
3. Preview the exact list of refs and SHAs for separate owner approval.
   Make recoverable private bundles for all approved tips before removal.
   Fetch each exact tip, verify it matches the approved SHA, bundle that
   ref and restore it into an empty repository as above. Record bundle
   paths, verified SHAs and restoration instructions privately.
4. Re-read identity, remote refs, ancestry, protections, PRs and active
   work immediately before deletion. Hold any changed evidence. Delete
   each exact approved ref with its exact lease. For an approved
   `refs/heads/plan/...` in `ref` and its reviewed SHA in `tip`:

   ```sh
   git push --force-with-lease="$ref:$tip" origin ":$ref"
   ```

5. Verify the approved refs are absent and record results. Stop on failure.
   Keep every local ref and worktree. Recovery needs owner approval and
   fresh checks, and preserves any subsequent work.
