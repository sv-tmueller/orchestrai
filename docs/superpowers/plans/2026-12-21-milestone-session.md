# Milestone session implementation plan

**Goal** Carry a single design decision through reviewed plan merges.
**Architecture** A trusted plugin CLI controls Git state. The host manages the
human decision and the developer and reviewer. Units 2 to 4.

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

- [ ] An explicitly approved design can resume on the other host in the same
  clone. A changed design, origin, branch or unknown owner blocks work.
- [ ] Independent worktrees can advance concurrently. A second worker for
  the same milestone is refused. Only reviewed plans enter the milestone.

## Not now

No integration writes, release, onboarding or active repo rule changes.

## Task 1. Approval, ownership and worktrees

- [ ] Create milestone.test.mjs and fixtures/autonomous/repo.mjs with a
  reusable temporary repo helper. Exercise two approved IDs on dev, a
  duplicate lock, legacy rejection, changed design, another clone and resume.
- [ ] Verify missing tool failure. Implement milestone.mjs and optional
  milestone-state.mjs. Use resolveGitWorkflow and require autonomous-v1.
  Accept safe lowercase slugs only. Use a private directory in git-common-dir,
  exclusive locks, atomic JSON and no shell interpolation.
- [ ] Provide approve, status, claim and pause actions. Bind explicit approval
  to origin, target branch, ID and exact design bytes. Pin a copy to compare
  on resume. Create milestone/<id> and a dedicated worktree from the verified
  tip. Produce a durable ledger and start time. Use an owner token or equivalent
  across host invocations. Never steal an existing claim. Allow separate IDs.
- [ ] Check the original worktree, recorded state and design before advancing.
  Document exact commands in .claude/skills/tm-advisor/session.md. Verify,
  commit and push as specified above.

## Task 2. Advance only reviewed work

- [ ] Extend milestone.test.mjs for an interrupted plan, unreviewed changes,
  modified design, wrong tip and a passing reviewed merge. Verify red.
- [ ] Extend milestone.mjs and session.md with plan start and reviewed finish.
  Scope plan branches by ID. Record the base, expected plans, current step
  and reviewed SHA. Require an Outcome and explicit passing review for the
  exact clean tip. Merge into the milestone, checkpoint progress and expose
  the completed tip only after all named plans. Keep evidence for recovery.
- [ ] Define the plugin handoff to planning, one developer, independent
  review, fix gates, suite and Outcome without further routine approval.
  Recheck after a pause. Verify, commit, push and record the ledger.

## Outcome

Implemented in 8441e31 and fbd8072. Approval and worktree ownership
stay in one clone. A paused claim can resume across hosts. A lost
owner token requires recovery. No background service runs after exit.
The installed CLI trial resumed a Claude Code claim in Codex after pause.
Unattended operation across machines was outside scope.

Independent review covered a65ea48 through 7851cf1. All 3,053 tests
passed. No deferred minor findings. The branch remains with Thomas
for the existing keep and integration decisions.
