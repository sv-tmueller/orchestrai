# Guard local profile implementation plan

Use Superpowers executing-plans, Native, one developer.
Review base: 9fe2a181bb896f5cf0ef47a622f5bfd03c8db20e

Goal: let Thomas keep protection and CI on the milestone PR without the agent verdict.
Spec: [Guard local profile](../specs/2026-12-18-guard-local-profile-design.md)

## Global constraints

Use Node built-ins and fixture responses. Never change live settings.
Keep full behaviour and tokens. Use one planner for Check, Apply and lookup.
All test paths below are under `.claude/workflows/__tests__/`.
For each task run the named tests with `node --test` before and after the
change. Expect the new cases to fail first and the whole file to pass after.
Run `npm test` before committing. Push only the plan branch after each task.

## Review Focus

A failed mark update must leave other repos' marks intact.
An incomplete PR history must never silently drop a required CI check.

### Task 1. Plan protection

- [x] In `repo-guard.test.mjs`, use baseFacts with profile local, labels,
      tests and merge options off. Given required lint and orchestrai/review
      and observed tests, assert the PUT keeps only lint. For a new rule,
      require the observed tests.
      With no CI and matching protection assert no writes. Cover absent,
      blocked and incomplete protection and a missing default branch.
- [x] In `.claude/skills/tm-repo-guard/repo-guard.mjs`, implement
      `facts.profile` per spec. Keep mark changes outside planChanges.
      Guard label and settings operations in buildWrites. Preserve existing
      full results. Verify, commit and push.

### Task 2. Read the profile

- [x] Extend `guard-repo-class.test.mjs` and `repo-guard.test.mjs`.
      Use the same owned repo with auto merge off. Expect unmarked lookup
      to fail, marked to pass, and a fresh lookup without protection to fail.
      Test canonical names, malformed lists, read errors and Check output.
- [x] Share state helpers in `.claude/guard/repo-state.mjs`, retaining
      repo-class exports. Read the list once per Check. Inject local and
      stateDir in fixtures. Use canonical facts.fullName before evaluation
      in collect and `.claude/guard/repo-class.mjs`. Render profile only
      for local entries. Verify, commit and push.

### Task 3. Confirm local Apply

- [x] Extend `repo-guard.test.mjs` with fake state and GitHub calls.
      Assert mark-only confirmation, stale and incorrect tokens, refusal
      for orgs and CI flags, preserved marks, damaged files, write failure,
      failed PUT then plain retry, successful reread and plain no-op.
      Pin usage in `repo-guard-skill-text.test.mjs`.
- [x] Add optional state after clock in runApply. Wire the CLI to real
      state. Use the existing write fence. Bind local profile and pending
      mark to the token. Confirm before saving, preserve unrelated entries,
      stop on failure and reread both sources. Explain owner confirmation,
      machine scope and CI limits in `.claude/skills/tm-repo-guard/SKILL.md`.
      Verify, commit and push. Stop after the last ledger entry.

## Outcome

Built on `plan/guard-local-profile`. Thomas asked to build after the design
review. The session took that as authorization to execute and skipped the
separate plan confirmation. This differs from the trial in brief 5.2.

- One general-purpose developer (GPT-6.2 Astra) ran all three tasks with
  executing-plans, pushed each and stopped at the ledger. One reviewer
  (GPT-6.3 Astra) fixed two cases with failing then passing tests. Unknown
  protection and incomplete GitHub responses now block local setup.
- Both agents and the lead ran at medium effort. No issue, PR, finish
  menu or extra review. No interruptions or old workflow overrides.
- 4,156 tests passed. A temporary home and fake gh exercised the actual
  CLI. Preview wrote nothing. Confirm kept lint and removed the verdict.
  Plain Apply then had nothing to change.
- No scope rulings. Deferred recovery from an interrupted mark update to
  docs/later.md. The machine mark remains editable by a shell.
- Unverified: live GitHub, simultaneous writers, owner trial and game run.

The Codex run took about six minutes from the build request through review.
There was no separate second approval to time. Developer peak input was
62,586 tokens. Codex usage through review follows. Input includes cache hits.
The Claude transcript tool could not price this run. The result cannot
establish savings against the earlier Claude trial.

| Role | Input | Cached | Output |
| --- | ---: | ---: | ---: |
| Lead | 1,553,480 | 1,534,784 | 4,063 |
| Developer | 1,133,606 | 1,081,875 | 7,105 |
| Reviewer | 455,256 | 421,942 | 3,145 |

The game migration preview exposed two jobs already covered by one required
gate. Thomas approved preserving the existing CI list. Local Apply now
uses PR history only when creating protection.
