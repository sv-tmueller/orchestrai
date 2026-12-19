# Guard simplification implementation plan

**Goal** Make local protection the only setup path for personal repositories.

Review base: b747e44489fcdc726f3e421cb17413dde824db85

**Spec** [Retirement design, stage 2](../specs/2026-12-19-retire-legacy-design.md).
Read AGENTS.md and the stage 3 boundary before execution.

**Execution** One general-purpose developer runs the whole plan on
`plan/guard-simplification` with superpowers:executing-plans, Native, after
Thomas confirms this plan. No parallel groups.

**Architecture** Keep the Node CLI and Markdown skill. Reuse the released
local protection planner, confirmation token, machine state and reread.
Remove obsolete entry points and narrow the write guard itself. Keep shared
read helpers callable by the existing classification and policy modules.

## Done means

- Check stays read-only. Plain Apply and --local produce the same local
  preview and confirmation, including on an unmarked machine. No legacy
  setup, status instructions, CI installation or label and merge mutations.
- Only a fresh confirmed preview can add a local mark or update protection
  on the verified owner's default branch. Preserve existing required CI,
  remove only orchestrai/review from the checks and keep PR protections.
- Unsupported commands and uncertain targets cannot write. The full suite
  passes, including the independent guard readers and the inbox.

## Not now

Leave trusted policy migration, lookupRepoClass changes and final alignment
of Check with those readers for stage 3. No new enforcement, live guard
runs, migrations, consumer edits, plugin updates or releases. No changes
to the existing local protection defaults or the repository's own CI.

## Global constraints

Use the existing Node test runner and zero new dependencies. In this plan
the skill directory is `.claude/skills/tm-repo-guard/` and the test directory
is `.claude/workflows/__tests__/`. Commands below run from the repo root.
Use the existing fake GitHub runners, injected machine state and temporary
fixtures only. No live API writes. Keep the read guard, signed-commit
refusal, config directory reports and coverage of malformed responses.

For each task run the focused command before and after the implementation.
Expect the new checks to fail first for the intended reason and every
focused test to pass afterward. Run `git diff --check` and `npm test`
before committing. Push this plan branch and record the result in the
local ledger after each task. Stop after the last ledger entry.

## Review focus

A replacement PUT must not silently lose required CI or overwrite an unreadable rule.
A stale or misdirected confirmation must not change protection or the machine mark.

### Task 1. Route the CLI through local setup

Modify `repo-guard.mjs`, `SKILL.md`, `repo-guard.test.mjs` and
`repo-guard-skill-text.test.mjs`. Use the latter two in the focused run.

```sh
node --test .claude/workflows/__tests__/repo-guard{,-skill-text}.test.mjs
```

- [x] Extend the existing local Apply fixture. Assert
      `assert.deepEqual(invoke(), invoke('--local'))` for mark only, missing
      protection, an existing verdict alongside CI, and a marked retry.
      Confirm preview purity, equal tokens, stale token rejection, reread
      and a second preview with nothing to change. Check failed mark and
      failed PUT separately. A failed PUT may leave a mark, never success.
- [x] Add usage tests for statuses, --install and --test alone or together,
      with and without --local. Require exit 2, no token, no suggested
      status command and zero writes. Add skill checks for the same two
      Apply spellings, exact token, fresh owner yes and refusal behavior.
      Run the focused command and inspect the failures.
- [x] In main, argument parsing and runApply, keep no-argument Check and
      `apply <repo> [--local] [--confirm <token>]`. Both spellings read
      local marks strictly and gather local facts. Reject malformed state,
      unknown owner or default branch, organizations, archived targets
      and unavailable or incomplete protection before any mark or PUT.
      Keep mark-only approval, token validation and after-write verification.
      Remove runStatuses and the CI setup dispatch. Update usage, preview
      and skill instructions together. Retain the existing owner and
      target checks on every invocation.
- [x] Keep local Apply refusal and retry tests. Replace superseded CLI
      and skill expectations in place. Keep any shared pure helper tests
      until their implementation is retired. Repeat focused and full checks.
      Commit as `feat: use local protection for every guard apply`.

### Task 2. Remove legacy writes and the CI installer

Modify `repo-guard.mjs` and `repo-guard.test.mjs`. Delete the skill's
`templates/ci.yml` and its exclusive `ci-template-policy.test.mjs`.
Remove the obsolete template pointer in `.claude/process-core.md` and its
special case in `light-flow-text.test.mjs`. Keep actual CI policy tests.

```sh
node --test .claude/workflows/__tests__/{repo-guard*,guard-*,light-flow-text}.test.mjs
```

- [x] Turn former positive mutation examples into negative write tests.
      Require isAllowedWrite and writeGuarded to refuse repo PATCH,
      label changes, CI file, branch, PR, merge and deletion operations,
      status writes, wrong targets and malformed protection. Assert the
      fake writer never runs on refusal. Verify the only permitted operation
      is a validated PUT for this target's encoded default branch.
- [x] Test that buildWrites never emits retired operations even with old
      labels, tests without CI or different merge settings. For existing
      protection include required checks absent from recent PRs, and keep
      the zero-check case after removing the last legacy verdict. For new
      protection retain observed CI. Exercise old labels with both.
      Run the focused command and inspect the failures.
- [x] Remove the retired write paths, validators, CI provisioning helpers,
      workflow template and exclusive fixtures. Preserve helpers still
      used by newestChecks, gatherFacts, evaluate, Check and the policy
      readers. Keep the exact protection body and target validation.
      Preserve local planning for the CLI. Keep any temporary full-profile
      compatibility read-only until stage 3.
- [x] Remove dead imports and template references in the named files.
      Re-run focused and full checks. Commit as
      `refactor: restrict guard writes to branch protection`.

### Task 3. Verify Check and record milestone progress

Modify `repo-guard.mjs`, `repo-guard.test.mjs`, `docs/milestone.md` and
`orientation-files-text.test.mjs`. Use `guard-repo-class.test.mjs` only
to scope existing reader parity fixtures to their shared behavior if needed.

```sh
node --test .claude/workflows/__tests__/{repo-guard*,guard-*,orientation-files-text}.test.mjs
```

- [x] Add Check fixtures for compliant protection with and without a mark,
      a marked repo missing protection, and blocked or unreadable protection.
      Show protection and mark separately. Unmarked means locally not set
      up even if protection is compliant. Blocked or unknown takes precedence.
      Assert no retired setup advice, writes or automatic enrollment.
      Check config reporting remains read-only. Pin the updated milestone
      order and run the focused command.
- [x] Use local facts for CLI collect and render. Report the missing mark
      separately from protection gaps. Keep the unmarked decision in the
      CLI layer so trusted policy evaluation stays independent. Preserve
      lookup and policy behavior until stage 3. Keep explicit tests for
      any transitional difference between CLI and lookup, including the
      unmarked case. Do not remove the parity suite wholesale.
- [x] Record Advisor as kept and Guard as running with a link to this plan.
      Preserve the other three planned stages and the owner release gate.
      Update the orientation assertion to recognize kept. Repeat focused
      and full checks. Commit as `feat: report local guard readiness in check`.

One reviewer checks Review base..HEAD. The lead records the Outcome,
unverified live behavior and any deferred findings before ledger cleanup.
Keep the plan branch for trial. No plan PR or integration.

## Outcome

The same local preview and confirmation now cover both Apply spellings.
The only permitted remote write is a validated default branch protection
PUT. Check reports the machine mark separately. The milestone records
Advisor as kept and Guard as running pending Thomas's decision.

All three tasks passed their focused and full checks. Review commit
7a77a9c fixed five regression cases, each reproduced before the fix.

- Keep GitHub App bindings, including multiple providers for one check,
  and invalidate confirmation when bindings change.
- Reject stale confirmation for a mark alone after protection changes.
- Refuse unknown archive state and a missing default branch.
- Refuse malformed protection, review fields, provider IDs or check names.
  Apply requires an explicit status setting. Null is valid. Omission stops it.
- Report failure if the reread loses required CI or its provider bindings.

No scope changes or deferred minor findings. The full suite passed 3,562
tests. The count fell from 4,191 as coverage exclusive to retired commands,
the installer, its template and obsolete mutations was removed.

Verification used fixtures only. No live guard run or GitHub protection
write was attempted. Stage 3 still owns classification and trusted policy.
Until then, Check and lookup can disagree on unmarked repositories or
repositories without auto merge. No enforcement hook was added.
