# Autonomous workflow selection implementation plan

**Goal** Let an installed plugin distinguish an explicit request for the
new workflow from an existing local setup without changing its permissions.

Review base: a65ea488d66c344ae440e6dda6df0092d6ad3ce3

**Spec** [Autonomous workflow and parallel milestones](../specs/2026-12-21-autonomous-workflow-design.md),
delivery unit 1. Read the spec and AGENTS.md before starting.

**Execution** One general-purpose developer runs both tasks with
superpowers:executing-plans, Native, on plan/autonomous-workflow after
confirmation. No parallel groups. Budget 1 to 2 human hours.

**Architecture** Reuse the zero-dependency Node integration resolver and
its pinned AGENTS.md read. Expose a separate read-only workflow query.
Preserve existing consumers and CLI output. Workflow selection conveys
no approval to write, integrate or release.

## Done means

- [ ] The plugin identifies legacy and explicitly opted-in configurations
  on either dev or next using verified remote evidence.
- [ ] Invalid or ambiguous workflow settings stop selection. Neither
  checkout edits nor examples can silently enable automation.
- [ ] Existing integration discovery, inbox and advisor behavior still pass.
  The new query reports the selected mode and pinned tips without writes.

## Not now

Do not change live AGENTS.md files, the active milestone, the advisor,
host installations or existing permissions. Approval storage, execution,
worktrees, integration, reporting, release and onboarding follow in units
2 through 9. Keep the new mode inactive until those safeguards are ready.

## Global constraints

Use built-in modules only. Run tests against local bare origins and saved
fixtures. Run each named test red before implementing and green afterward.
Before each commit run git diff --check and npm test, stage only listed
paths and inspect git diff --cached and git diff --cached --check. Explain
why in the commit body. Push each task to origin plan/autonomous-workflow
and record the result in the ledger. Stop after two failed fixes to the
same check. Never push to dev or main.

## Task 1. Resolve the declared workflow at a pinned commit

Files: .claude/tools/integration-branch.mjs and
.claude/workflows/__tests__/integration-branch.test.mjs.

- [ ] Import resolveWorkflow(heads, readAgents) alongside resolveIntegration.
  Use the existing fixture helpers for each branch. Check the absent
  setting returns legacy and the following declaration returns autonomous-v1.

```js
const read = () => agents(declaration(branch) + '- OrchestrAI workflow: autonomous-v1\n')
assert.deepEqual(resolveWorkflow([head(branch)], read),
  { branch, sha, workflow: 'autonomous-v1' })
assert.deepEqual(resolveIntegration([head(branch)], read), { branch, sha })
```

- [ ] Test CRLF, fenced examples, unrelated sections and a duplicate,
  empty or unsupported value. An example alone stays legacy. Recognize
  only the exact bullet under the single Local flow heading. Reject
  ambiguous settings there. Reuse rejectedEvidence for invalid heads and
  files. Assert exactly one read of the pinned SHA on a valid input.
- [ ] Run node --test .claude/workflows/__tests__/integration-branch.test.mjs
  and confirm the missing export causes failure.
- [ ] Extend declarations(text) to collect the new setting in the existing
  fence-aware pass. Factor the validated read into a private helper
  returning branch, sha and declarations. Keep resolveIntegration's
  existing shape and validation. Export resolveWorkflow using the same
  helper, validating the extra setting only for workflow selection.
- [ ] Repeat the targeted command and verify all cases pass. Apply global
  checks and commit as feat: resolve explicit workflow selection.

## Task 2. Expose a read-only query on both hosts

Files: .claude/tools/integration-branch.mjs, new .claude/tools/workflow-mode.mjs
and .claude/workflows/__tests__/integration-branch.test.mjs.

- [ ] Add subprocess tests beside fixture(t, branch). Run the new module
  with process.execPath and cwd set to repo.local. Assert exit zero and
  JSON matching the pinned branch, sha, mainSha and workflow. Set each
  mode in the seed repo, push and fetch in the disposable fixture. Change
  the checkout copy to the opposite mode and verify it has no effect.
- [ ] Assert stale tracking refs, duplicate settings and competing heads
  give nonzero exit with empty stdout. Compare status, HEAD and refs
  before and after each query. Verify the existing CLI still emits only
  branch, sha and mainSha.
- [ ] Run the same targeted command and confirm the new CLI is missing.
- [ ] Extract the existing resolveGit body into a private function taking
  cwd and a resolver. Keep resolveGit(cwd) using resolveIntegration.
  Export resolveGitWorkflow(cwd) using resolveWorkflow. Pass through all
  existing origin, tracking and blob checks. The new entry point prints
  JSON.stringify(resolveGitWorkflow(process.cwd())) on success. On error
  write a diagnostic to stderr and set process.exitCode to 1.
- [ ] Repeat the targeted tests and global checks. Commit as
  feat: report workflow mode from verified integration evidence.
  Push, record the final ledger line and stop for independent review.

## Review and handoff

Review only Review base..HEAD against Done means. Use the repository fix
gate. Run npm test, record rulings, deferred minors and unverified items
under Outcome before ledger cleanup. Keep and push the plan branch.

## Outcome

Implemented in fb6737d and 6e2e83d. The query reads the declaration at
the verified tip. An absent setting selects legacy behavior. This repo
remains on its current rules. No live adoption was attempted.

Independent review covered a65ea48 through 7851cf1. All 3,053 tests
passed. No deferred minor findings. The branch remains with Thomas
for the existing keep and integration decisions.
