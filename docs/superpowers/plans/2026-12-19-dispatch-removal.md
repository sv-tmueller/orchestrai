# Dispatch removal implementation plan

**Goal** Retire kickoff, role agents and host dispatch while keeping the five
local skills and the manually invoked Claude usage reader working.

Review base: 4a8578d7743e969f40f4d9d4463bb4c905830647

**Spec** [Retirement design, stage 4](../specs/2026-12-19-retire-legacy-design.md).
Read AGENTS.md and the stage 5 boundary before execution.

**Execution** After Thomas confirms, one general-purpose developer runs both
tasks on `plan/dispatch-removal` with superpowers:executing-plans, Native.
No parallel groups.

**Architecture** Move the standalone Node reader and its adjacent prices as
a pair. Then remove the entire dispatch path in one commit so no intermediate
commit leaves a broken import. Keep the existing Node test runner.

## Global constraints

- Use built-in Node modules and saved fixtures. Never open a real transcript.
- Test filenames below are relative to `.claude/workflows/__tests__/`.
- Use tracked files to identify removals. Leave local settings and untracked
  files alone. Do not edit the installed plugins or consumer repositories.

## Done means

- [ ] The plugin tree contains only tm-advisor, tm-grill-me, tm-inbox,
  tm-repo-guard and tm-security-audit as skills. No kickoff, Hermes skill
  variant, role agent, adapter, persona, dispatch prompt or seat probe remains.
- [ ] Explicit usage reports still read fixture transcripts and price data.
  No skill or hook starts transcript collection.
- [ ] The remaining suite passes, including local advisor behavior, its line
  cap, skill model checks, guard, inbox, audit and usage tests. An empty
  test directory still fails. No surviving executable imports a removed file.

## Not now

Stage 5 owns both manifests, README, setup and reference docs, process-core,
team-guide, AGENTS.md, the audit header, host trials and release. Keep
historical material, vendored code and licenses intact. No replacement
agents, host adapters or usage automation.

## Review focus

Check for startup failures from removed imports and lost usage reports
when the reader runs outside the plugin directory.

## Per-task checks

Watch the focused tests fail for the specified reason before implementation.
Repeat them after the change. Run `git diff --check` and `npm test` before
each commit. Stage only scoped paths. Inspect `git diff --cached --stat`
and run `git diff --cached --check`. Commit with the suggested subject
and explain why in the body. Push each task with
`git push origin plan/dispatch-removal`. Record results in the ledger.
Stop after two failed fixes for the same check.

### Task 1. Keep Claude usage reporting independent

- [ ] In `token-usage.test.mjs`, change both path lookups to use
  `.claude/tools/token-usage.mjs` and `.claude/tools/token-prices.json`.
  Preserve the CLI, pricing, deduplication, nested workflow and error cases.
  Run a fixture with an absolute project path from a temporary working
  directory without a prices override. Check the shipped rates are found.
- [ ] In `light-flow-text.test.mjs`, change the existing kickoff usage path
  assertion to `tools/token-usage.mjs`. Run
  `node --test .claude/workflows/__tests__/{token-usage,light-flow-text}.test.mjs`.
  Expect missing tool paths and the stale kickoff command.
- [ ] Move both files unchanged from `.claude/skills/tm-kickoff/` into
  `.claude/tools/` with git mv. In the existing command in
  `.claude/skills/tm-kickoff/SKILL.md`, replace only the relative script
  path. Keep the plugin root fallback. Add no lines. This keeps the command
  valid until Task 2 removes its caller. Add no new invocation.
- [ ] Repeat checks. Confirm the moves preserve file contents and modes.
  Commit `refactor: separate claude usage reporting from kickoff`.

### Task 2. Remove dispatch and keep independent coverage

- [ ] In `orientation-files-text.test.mjs`, expect Guard readers (kept)
  and Dispatch removal (running). Add a filesystem test for the exact five
  skill names and their SKILL.md files. Check for retired files using the
  existing repository root. Example assertions follow.

  ```js
  const skills = join(root, '.claude', 'skills')
  const names = readdirSync(skills, { withFileTypes: true })
    .filter(d => d.isDirectory()).map(d => d.name).sort()
  assert.deepEqual(names, ['tm-advisor', 'tm-grill-me', 'tm-inbox',
    'tm-repo-guard', 'tm-security-audit'])
  for (const name of names) {
    assert.ok(existsSync(join(skills, name, 'SKILL.md')))
    assert.ok(!existsSync(join(skills, name, 'SKILL.hermes.md')))
  }
  for (const path of ['.claude/agents', '.claude/adapters',
    'scripts/seat-stall-probe.mjs']) assert.ok(!existsSync(join(root, path)))
  ```

  Import the needed fs helpers. Git leaves empty directories untracked.
  Check for tracked or loadable contents if empty directories remain.
- [ ] Run `node --test .claude/workflows/__tests__/orientation-files-text.test.mjs`.
  Expect the extra kickoff skill and old milestone status.
- [ ] Preserve the independent cases in the mixed suites before removing
  their dispatch setup. In `light-flow-text.test.mjs` retain the local
  advisor scenarios, safe checkout, approvals, resume rules, vocabulary,
  label restrictions and the existing under-200-line assertion. Split
  shared assertions so the advisor still runs. Keep standalone checks for
  surviving docs including the team-guide cap until stage 5. Remove reads
  and tests specific to kickoff, roles, Hermes and retired dispatch.
  In `effort-policy.test.mjs` keep the skill frontmatter model restriction
  and its helpers for every remaining skill. Drop adapter and agent cases.
- [ ] Remove tracked files under `.claude/skills/tm-kickoff/`,
  `.claude/agents/` and `.claude/adapters/` including prompts and personas.
  Remove `.claude/skills/tm-advisor/SKILL.hermes.md` and
  `scripts/seat-stall-probe.mjs`. Leave the local advisor unchanged.
- [ ] Retire dispatch-only suites by basename below, each ending in
  `.test.mjs`. Keep any independent assertion found during inspection.

  ```text
  adapter-table          claude-code-subprocess   codex-adapter
  hermes-adapter         hermes-kickoff-skill-text hermes-openrouter
  hermes-pipeline        hermes-prompts           hermes-subprocess
  role-contract-sync     severity-floor
  ```

  Keep all `fixtures/token-usage/` files. In `.github/workflows/ci.yml`
  replace only the obsolete agent example in the Markdown coverage comment
  with the advisor test. Keep all workflow behavior unchanged.
- [ ] In `docs/milestone.md` mark Guard readers kept and Dispatch removal
  running. Link this plan. Repeat the orientation check and run
  `node --test .claude/workflows/__tests__/{light-flow-text,effort-policy,token-usage}.test.mjs`.
  Confirm actual advisor and skill model cases ran. Inspect remaining
  runtime references with git grep for the retired paths. Distinguish
  absence assertions and historical prose from imports or invocations.
- [ ] Verify the unchanged runner from an empty temporary directory.
  Require exit 1 and the no-test-files diagnostic. Leave the real suite intact.

  ```bash
  runner="$PWD/scripts/test.mjs"
  empty=$(mktemp -d)
  status=0
  output=$(cd "$empty" && node "$runner" 2>&1) || status=$?
  rmdir "$empty"
  test "$status" = 1 && printf '%s\n' "$output" | grep -F 'no test files found'
  ```

- [ ] Run the full checks. Compare retained suites against the review base
  and explain the test count change. Commit
  `refactor: remove legacy dispatch and role agents`. Stop after the ledger entry.

## Finish

One reviewer checks Review base..HEAD against Done means. Follow AGENTS.md
for fixes. The lead records the coverage retained, test counts, rulings,
deferred minors and unverified host behavior in an Outcome commit before
ledger cleanup. Keep and push the plan branch for Thomas to try. No PR,
integration or release.

## Outcome

The plugin tree now contains tm-advisor, tm-grill-me, tm-inbox,
tm-repo-guard and tm-security-audit. Kickoff, both Hermes variants,
six role agents, adapters, prompts, personas and the stall probe are gone.
No remaining executable imports them or starts transcript collection.

The Claude usage reader and its prices moved unchanged to .claude/tools.
A fixture run outside the plugin directory loaded the shipped prices.
No real transcripts were read. The empty test runner exited 1 as expected.

The full suite passed 2,930 tests in the worktree and a clean Git export.
From 3,553 tests at the review base, 625 dispatch cases were retired and
two checks were added for plugin contents and usage outside the plugin.
The advisor scenarios and cap, model restrictions, guard, inbox, audit
and usage coverage remain.

One ruling kept three independent document checks from the retired role
suites in role-contracts-text.test.mjs. Revisit those checks alongside
role-contracts.md in stage 5. The independent review of 4a8578d..ffc252e
found no issues. No deferred minors.

Fresh and upgraded host installs remain unverified until stage 5.
The branch is ready for Thomas's keep decision.
