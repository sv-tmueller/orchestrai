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

- [ ] In `repo-guard.test.mjs`, use baseFacts with profile local, labels,
      tests and merge options off. Given required lint and orchestrai/review
      and observed tests, assert the PUT requires lint and tests only.
      With no CI and matching protection assert no writes. Cover absent,
      blocked and incomplete protection and a missing default branch.
- [ ] In `.claude/skills/tm-repo-guard/repo-guard.mjs`, implement
      `facts.profile` per spec. Keep mark changes outside planChanges.
      Guard label and settings operations in buildWrites. Preserve existing
      full results. Verify, commit and push.

### Task 2. Read the profile

- [ ] Extend `guard-repo-class.test.mjs` and `repo-guard.test.mjs`.
      Use the same owned repo with auto merge off. Expect unmarked lookup
      to fail, marked to pass, and a fresh lookup without protection to fail.
      Test canonical names, malformed lists, read errors and Check output.
- [ ] Share state helpers in `.claude/guard/repo-state.mjs`, retaining
      repo-class exports. Read the list once per Check. Inject local and
      stateDir in fixtures. Use canonical facts.fullName before evaluation
      in collect and `.claude/guard/repo-class.mjs`. Render profile only
      for local entries. Verify, commit and push.

### Task 3. Confirm local Apply

- [ ] Extend `repo-guard.test.mjs` with fake state and GitHub calls.
      Assert mark-only confirmation, stale and incorrect tokens, refusal
      for orgs and CI flags, preserved marks, damaged files, write failure,
      failed PUT then plain retry, successful reread and plain no-op.
      Pin usage in `repo-guard-skill-text.test.mjs`.
- [ ] Add optional state after clock in runApply. Wire the CLI to real
      state. Use the existing write fence. Bind local profile and pending
      mark to the token. Confirm before saving, preserve unrelated entries,
      stop on failure and reread both sources. Explain owner confirmation,
      machine scope and CI limits in `.claude/skills/tm-repo-guard/SKILL.md`.
      Verify, commit and push. Stop after the last ledger entry.
