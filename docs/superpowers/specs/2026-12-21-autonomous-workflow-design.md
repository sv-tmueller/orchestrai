# Autonomous workflow and parallel milestones

Thomas wants to approve a milestone design once and return for the release
decision. Routine planning, testing, review and integration should proceed
without repeated prompts. This is the next milestone. The current inbox
rollout continues under its existing rules.

## Approaches

Thomas chose isolated milestone worktrees with sequential integration.
Sharing one checkout would mix pending edits. Sending each finished plan
straight to dev would put unfinished milestones in a release.
Keeping the workflow in every AGENTS.md would require repeated edits across
repositories. Central plugin rules let each repo keep its own commands and
restrictions, at the cost of requiring a compatible plugin on both hosts.

## Done means

- [ ] In Codex and Claude Code, one explicit design approval covers planning,
  building, review and integration of that milestone. A restart preserves
  the decision. A wider scope needs a new decision.
- [ ] Two milestones can run concurrently. Each resumes independently.
  Only complete, verified milestones reach the configured integration branch.
- [ ] The completion report names what shipped to integration, checks,
  time, token usage and estimated API costs in USD and EUR. Missing data
  stays visible. Thomas sees all pending changes before approving a release.
- [ ] A new personal repo can start from the advisor. Existing projects
  keep their rules and active work. A second setup makes no changes.
- [ ] Trials on both hosts cover a new repo and an upgraded repo, including
  interrupted work, a competing integration and a changed release candidate.

## Approach

- Pays with: Replace the advisor's separate plan confirmation, trial and
  keep prompts with a workflow handoff. Preserve legacy decisions in the
  legacy workflow. Keep the existing advisor line cap.

## Workflow

Keep the advisor as the entry point. Hand execution to a separate plugin
workflow. The advisor itself never launches a developer or operates a PR.
Update the rules and tests that require separate plan and keep decisions
only for repos that adopt the new flow. Honor stricter local instructions.

After the builder check, show the milestone design with Done means and
Not now. Record Thomas's explicit approval against repository identity,
milestone ID, design revision and integration target in local workflow state.
A commit, note or Outcome alone grants no permission. Resume the last
verified step in the original worktree. If evidence is missing or conflicts,
pause that milestone and explain the missing decision. Never start a second
worker for the same task.

My proposed default is to checkpoint on each completed step and resume
when the advisor is reopened. No background service runs after host exit.
Both hosts share an exclusive milestone lock in the common Git directory.
Use one clone per milestone. Hold work in a second clone if it lacks the
original approval and ownership record. Leave uncertain locks for recovery.

Split work into plans of 1 to 3 human hours. Keep the existing test-first
steps, review base, independent review, fix limits and Outcome records.
Automatically merge passing plan branches into their own milestone branch.
Stop for unsafe operations, a change in direction, wider scope or repeated
check failure. Report the blocker and preserve work. Other independent
milestones can continue.

## Parallel work and integration

My proposed layout uses docs/milestones/<id>.md per milestone and unique
plan and spec paths. Keep reading docs/milestone.md for legacy work.
Start milestone/<id> from verified dev or the repo's existing next.
Give each its own worktree, ledger and usage record. Scope plan branches
by milestone. Run plan work in separate checkouts where required.

Serialize integration per repository. Fetch the latest verified integration
tip, combine it with the reviewed milestone in an isolated checkout and run
the full applicable suite on that candidate. Respect branch protections.
If the repo requires a separate integration PR, pause and report that
requirement. This proposal automates the release PR only.
Publish only a fast-forward from the expected tip. If another writer wins,
rebuild and retest against the new tip. Stop on conflicts or uncertain
ownership. Verify the remote contains the candidate before declaring success.
On restart check ancestry before retrying. Remove only clean, idle worktrees
created by this workflow after confirming the work is integrated. Preserve
branches and leave unrelated checkouts alone.

## Completion and release

Say plainly that the milestone is done once remote integration is verified.
Summarize changes, checks, anything unverified, elapsed wall time and
estimated human effort saved when supportable. Count each host and worker
usage record once. Reuse .claude/tools/token-usage.mjs and its dated
price table for supported records. Separate model, input, cached input and output categories
as supported by the provider. Use dated model prices and a dated USD to EUR
rate. Label API equivalents as estimates. Mark incomplete coverage, unknown
prices or unavailable conversion explicitly. Never infer billing from a
subscription or count overlapping worker time twice as elapsed time.

Then list every unreleased milestone and any other changes between verified
main and integration. Identify running milestones as excluded. Ask Thomas
whether to release the listed changes to main. A decline leaves integration
intact. Bind approval to both tips. If either changes, show the new scope
before asking again. Use the existing checked milestone PR and merge commit
after approval. Verify the result. Never push directly to main.

## Adoption

On first advisor use in a personally owned repo, detect missing setup before
normal branch resolution. Keep installation side-effect free. Preserve
project instructions, CI, branch protections and unique CLAUDE.md content.
Keep the local flow and integration declaration, test commands and guardrails
in AGENTS.md. Reference it from CLAUDE.md. Detect commands from project
evidence. Reuse a single verified dev or next. For a fresh setup with neither,
create dev from the verified default branch when authorized. Stop on
ambiguous heads, unsafe edits or conflicting instructions. Follow host
requirements to reload instructions before relying on them.

For configured repos, preview only the changes needed to replace copied
workflow rules with the plugin reference. Group exact diffs for a single
owner decision across the eight consumers. Recheck each target before
applying. Hold changed or ambiguous repos. Legacy repos keep their current
behavior until adoption.

## Suggested delivery order

Each item is a separate planning unit of 1 to 3 human hours. Split further
before building if needed.

1. Define the opt-in plugin rules and legacy compatibility checks.
2. Record design approval and resume decisions.
3. Isolate milestone files, branches, worktrees and ledgers.
4. Automate plan execution and reviewed plan merges.
5. Serialize integration and verify recovery after interruptions.
6. Collect usage and calculate dated API estimates.
7. Render completion reports and gate the checked release.
8. Initialize new repos and prepare upgrade previews.
9. Trial both hosts with saved fixtures and disposable repositories.

## Not now

- Replacing the active milestone or changing an in-flight plan's approvals.
- Renaming integration branches, changing protections or deleting branches.
- Live consumer upgrades without separate approval of the preview.
- Automatic releases to main, selective releases or actual billing reconciliation.
