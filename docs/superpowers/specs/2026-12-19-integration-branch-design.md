# Use dev for integration and retire released plan branches

This is the next milestone after PR #699. Thomas wants to start from clean
main with tm-advisor, work on dev and remove completed plan branches after
release. This revisits branch naming in the operating model. The nine
targets are OrchestrAI and the eight consumers in the private rollout
inventory from the previous release. Keep private details outside Git.

## Approach

A simultaneous rename would break installed copies that require next.
Keeping two permanent integration branches could let them diverge.
Ship support for both names first, then move one repository at a time.
Each repository has exactly one integration branch. Existing next repositories
continue working until moved. Use dev for new setups.

## 1. Resolve the integration branch

Use a shared, read-only Node resolver in the plugin for tm-advisor and
tm-inbox. The only accepted names are next and dev. Discover the two
exact remote heads on the verified origin. Require exactly one to exist
and read its root AGENTS.md at the observed commit. Require one local
flow declaration and one matching integration declaration in the Local
flow section. Accept the existing bullet format and LF or CRLF. Never
execute repository content or interpolate it into a command. Reject
symlinks, missing or duplicate markers, unknown names, both heads, neither
head, ambiguous identity and incomplete reads. Never fall back to a
cached remote ref. Use the existing Git transport for advisor and the
verified GitHub identity and API for inbox. Test the same cases for both.

Current project and host rules still apply. A stale branch name on main
does not authorize a switch against conflicting instructions. Report the
verified branch and ask Thomas to open it in a fresh session if rules
conflict. If the current checkout prohibits advisor, follow the manual
route. Do not promise automatic entry on old consumer main branches.
Resolve this through each project's regular milestone release.

From permitted clean main, switch to the verified branch and fast-forward
a behind local tracking branch even when starting from main. From the
integration branch update only when strictly behind. Create tracking
when absent. Preserve the existing ignored-file, dirty, detached, unrelated,
diverged, ahead, worktree and target-instruction checks. Stay on current
plan branches. A stale local next after migration gets manual guidance,
never an automatic reset, rename or delete. Use the resolved name for
plan ancestry, keep decisions and the release PR source. Keep all advisor
approval gates and the under-200-line test.

- Pays with: replace the advisor's hardcoded next discovery and remote
  existence checks with the resolver's validated result.

## 2. Preserve inbox evidence and document the workflow

Preview stays available when setup is missing. Require verified setup
for save and close. Save on a clean dedicated inbox branch descended from
the current verified integration SHA. Keep exact backlog, issue, origin,
owner, receipt and separate closure approval checks. Existing receipts
still describe issue evidence. Re-preview closure on the resolved branch
and show its name and SHA. Include the branch name and SHA in the token.
Recheck resolution and tip immediately before each write. Stop on a rename,
including a same-SHA rename, or any changed evidence. Never retry a write
without a fresh preview and approval. Use disposable Git remotes and saved
API responses only.

Update active instructions, setup, README, milestone, operating model and
tests. Use the configured branch in prose. Keep OrchestrAI's declaration
at next through the compatibility release. Preserve historical documents.
Document the post-release cleanup procedure below. Keep the two plans
within 1 to 3 hours each. Plan 1 covers resolver and advisor. Plan 2 covers
inbox, guidance and release checks. Each starts from the previous kept tip.
Run npm test at each boundary. Test fresh and upgraded plugin discovery
on both hosts in isolation and record any unverified behavior.

## Owner rollout after the compatibility release

Use one checked milestone PR from next to main with a merge commit.
Verify installed copies on both hosts support both names before cutover.
Use a private runbook and inventory. No automatic changes by either skill.

1. Recheck repository identities, default main, branch names and tips,
   protection and rulesets, open PRs, active worktrees, remote consumers,
   CI filters and active instructions. Hold conflicts or unknowns. Keep
   dirty worktrees untouched. Record per-repo instructions and exact diffs.
   Get Thomas's explicit approval for the live cutover and its commits.
2. Back up the old tip to a private Git bundle and verify restoration in
   an empty repo. Prepare one reviewed instructions commit per repo from
   that tip. Change only branch references in active workflow instructions,
   including the declaration. Preserve project checks and ordinary uses
   of the word next. Run applicable checks. Recheck old tip and absent dev.
3. For eligible unprotected branches publish dev at the prepared child
   and remove next in one atomic Git push with explicit leases on both
   refs. Never overwrite an existing dev. Stop on unsupported atomic push
   or changed refs. Verify dev, old-tip ancestry, branch rules, absent next
   and unchanged main. Stop the batch on failure. Restore a missing original
   from the verified backup only with owner approval and fresh ref checks.
4. Update clean local tracking branches only with permission and exact
   ancestry checks. Report other worktrees and machines needing manual
   attention. Verify advisor and inbox read-only discovery for each target.
   Carry changed instructions to main through each project's own PR.

## Cleanup after releases

Keep GitHub auto-deletion off. After a successful release, prepare an
owner-reviewed list of remote plan/* tips reachable from both current
main and the integration branch. The initial inventory counted ten such
tips. Recompute it. Hold protected refs, open PR heads or bases, work in
use, unknown ownership, changed tips, and any branch needed to resume work.
Keep main, next, dev, all other names and all integration-only work.
A merged PR label alone is insufficient. Verify recoverable private
bundles for exact approved tips before deletion. Recheck eligibility and
delete by exact lease only after approval of the concrete list. Verify
absence and record restoration instructions. Never delete local branches
or worktrees. Use the second parent of the verified two-parent release merge on
main as the released integration tip. Match it to the milestone file and
the final named plan's Outcome commit in Git history. Require that the
previous main parent lacked that Outcome and the integration parent
contains it. Confirm the merge is on origin/main and the integration tip
is reachable from the current integration branch. If history is shallow,
ambiguous or missing, ask Thomas. Test a fresh checkout after deleting
merged plan refs and a later unrelated backlog commit. Do not require a
plan to record its own future SHA.

## Done means

- [ ] Both branch names pass shared resolution tests. Ambiguity stops
      checkout and inbox mutations. Clean main reaches the right allowed
      branch. Unsafe checkouts remain untouched.
- [ ] Both inbox paths preserve evidence and reject stale confirmation
      across branch changes. Independent skills and checks pass.
- [ ] The compatibility release and rollout are separate decisions.
      Record the nine verified migrations or explicit holds, the cleanup
      inventory, backups, outcomes and remaining manual steps privately.

## Not now

No arbitrary ref names, automatic issue operations or branch deletion,
changes to default branches, visibility or protection, forced checkout,
mass main edits, deletion of unrelated branches, new skill or hosted bot.
Design and implementation approvals alone authorize no live migration,
release, plugin installation or branch deletion.
