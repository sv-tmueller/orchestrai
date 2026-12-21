# Verified milestone integration implementation plan

**Goal** Integrate only completed milestones, one verified candidate at a time.
**Architecture** Unit 5 uses the session state and the pinned integration
resolver. The host runs the project checks in an isolated candidate checkout.

Review base: a65ea488d66c344ae440e6dda6df0092d6ad3ce3

**Spec** [Autonomous workflow](../specs/2026-12-21-autonomous-workflow-design.md).
Thomas approved all nine units together. Keep the shared plan branch
plan/autonomous-workflow and review the combined change once at the end.

**Execution** One general-purpose developer, superpowers:executing-plans,
Native. No parallel groups. Budget 1 to 3 human hours. Use built-in Node
modules and Git only. Keep the existing flow active for this repo.

## Global constraints

For each task run its targeted node --test file red first and verify the
failure, then green. Use local bare remotes, saved examples and disposable
checkouts only. Test files live in .claude/workflows/__tests__ and tools
in .claude/tools. Run git diff --check and npm test before each commit.
Stage only named files, inspect the staged diff and check whitespace.
Use a conventional commit with a reason in the body. Push each task to
origin plan/autonomous-workflow, then record the ledger line. Stop after
two failed fixes for the same check. Leave review and cleanup to the lead.

## Done means

- [ ] Two milestones finishing against one tip both survive sequential
  integration. Conflicting work stays isolated. A stale test result cannot
  publish a different candidate. A restart can verify a completed push.
- [ ] Cleanup preserves dirty or unrelated worktrees and all branches.

## Not now

No live integration, bypass of protection, force update or release.

## Task 1. Prepare, publish and recover

- [ ] Create integration-candidate.test.mjs using the session fixtures.
  Exercise incomplete and legacy work, two interleaved candidates, a competing
  remote commit, conflicts, failed checks, interruption and dirty cleanup.
  Verify red before implementing.
- [ ] Create integration-candidate.mjs and extend session helpers as needed.
  Lock across linked worktrees. Fetch and resolve the target anew. Require a
  completed, approved and unchanged milestone. Build a no-ff merge in an
  isolated detached checkout. Record base, candidate and source SHAs before
  checks. Run trusted project checks as argv or require explicit host evidence
  bound to that exact clean candidate. Rebuild and retest after tip changes.
- [ ] Publish with a non-forced push only to the configured integration
  branch. Refuse main. Fetch and verify remote ancestry before success.
  Recover uncertain push results by checking ancestry first. Release the
  lock safely. Clean only proven owned, clean and idle worktrees after success.
- [ ] Document commands and recovery in .claude/skills/tm-advisor/integration.md.
  Verify red to green, full checks, commit, push and record the ledger.

## Review focus

Do not lose ignored files during worktree cleanup.

## Outcome

Implemented in 21b8d50. A run stops after three moving candidates.
Publication uses a normal fast-forward push after rechecking the target.
Git can still accept a move to another ancestor between that check and
push. Tests covered competing work, conflicts and interrupted pushes on
disposable origins. No live integration or branch protection change ran.

Independent review covered a65ea48 through 7851cf1. All 3,053 tests
passed. No deferred minor findings. The branch remains with Thomas
for the existing keep and integration decisions.
