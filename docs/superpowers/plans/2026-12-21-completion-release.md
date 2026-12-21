# Completion report and release implementation plan

**Goal** Report measured effort and ask once about an exact release.
**Architecture** Units 6 and 7 use offline usage records and verified Git
evidence. The plugin hands the checked PR process to the host after approval.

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

- [ ] Report elapsed wall time, supported usage once per event and dated
  API-equivalent USD and EUR. Identify unavailable and partial data.
- [ ] Show included milestones, other commits and excluded running work.
  Release approval expires on a changed tip. Verify a two-parent release.

## Not now

No guessed rates, billing access, automatic release or live PR.

## Task 1. Measure effort

- [ ] Create completion.test.mjs and fixtures/autonomous usage examples for
  both hosts. Test duplicates, missing coverage, cached categories, unknown
  models, dated rates, unavailable FX and overlapping worker time. Verify red.
- [ ] Reuse token-usage.mjs pricing by extracting the shared function into
  a module or guarding its CLI. Preserve existing behavior. Create completion.mjs
  with a JSON input for scoped host records, model, event ID, tokens,
  start and end times, optional human estimate and dated conversion. Support
  Claude message records and Codex token_count last_token_usage, accounting
  for cached tokens already included in input. Use the existing rate file
  and allow dated overrides. Never print transcript content.
- [ ] Test known arithmetic and conditional human estimates. Document exact
  report inputs and example commands in .claude/skills/tm-advisor/completion.md.
  Verify, commit, push and record the ledger.

## Task 2. Bind a release to its preview

- [ ] Create release-preview.test.mjs. Use temporary Git origins to exercise
  multiple included milestones, other commits, unreleased work, declined
  release, a changed head or base and a verified merge commit. Verify red.
- [ ] Implement release-preview.mjs. Resolve verified opted-in tips after
  fetch. Show the complete main..integration range, milestone files, other
  commits and active local exclusions. Require explicit approval of the two
  previewed tips and repository identity. Recheck both before handoff.
  Verify first-parent main merge ancestry with both approved parents.
- [ ] Extend completion.md with completion wording, the release question,
  decline path, required checks, exact head and base revalidation, merge
  commit only and post-merge verification. No direct writes to main.
  Verify, commit, push and record the ledger.

## Outcome

Implemented in 07e8b4a and 40f8a29. Prices and conversion use dated
snapshots with overrides. Missing coverage remains visible. Review fixed
an interrupted push appearing in both included and excluded work.
The regression failed before 7851cf1 and passed afterward. The installed
trial excluded a second unfinished milestone. Live PR creation, billing
and release were outside the trial.

Independent review covered a65ea48 through 7851cf1. All 3,053 tests
passed. No deferred minor findings. The branch remains with Thomas
for the existing keep and integration decisions.
