# Release the local workflow

Review base: 38455cd8eb69717341f2ea25298da333ea770b3a

Use Superpowers executing-plans, Native, one general-purpose developer.
[Approved design](../specs/2026-12-18-local-flow-release-design.md).
The lead handles integration and release after the branch review.

## Done means

One set of local instructions for Claude Code and Codex. An approved
shortcut for small changes. Accurate installation, setup and milestone
documentation. One checked milestone PR from next to main.

## Not now

Leave capped files, role agents, adapters, consumer repos, hooks,
credentials, licenses and the parked isolation branch alone.

## Global constraints

Zero dependencies. Keep project safety, testing, writing, CI and line-cap
rules. Preserve the old pipeline for explicit use. At each task run the
named tests with `node --test` before and after the edit. Expect new cases
to fail first and the full files to pass after. Run `npm test` before
committing each task. Push only plan/local-flow-release.

### Task 1. Share local instructions

- [x] In `.claude/workflows/__tests__/orientation-files-text.test.mjs`,
      replace obsolete import and paragraph assertions with checks for
      the single import, local plan approvals, small-change path, guarded
      inbox and opt-in legacy flow. Retain the unrelated orientation tests.
- [x] Make `CLAUDE.md` contain only the AGENTS import. Update `AGENTS.md`
      to stand alone without loading process-core or team-guide for local
      work. Keep their applicable rules, including code style, conventional
      commits, test-first, npm test, CI limits, no direct integration and
      template-first changes. Keep the line-cap payment rule intact.
- [x] Show the exact low-risk edit and get approval before implementing
      it on its own branch. Verify and report without formal design, plan
      or review. Normal plans retain two approvals, one developer, one
      gated review and the owner keep decision. Never close inbox items
      automatically. Verify, commit and push.

### Task 2. Document and verify adoption

- [x] Add targeted text tests for the two install paths, local setup,
      organization exclusion, advisory guard and one milestone merge.
      Update only obsolete expectations in existing tests. Keep the
      legacy contracts for the explicit issue workflow.
- [x] Rewrite the local entry points in `README.md` and
      `NEW-PROJECT-SETUP.md`. Show the path from an idea to a kept plan
      to one merge commit. Keep the Hermes section and licensing. Label
      remaining legacy material clearly. Explain how to remove conflicting
      global imports without discarding unrelated instructions.
- [x] Document Claude Code's marketplace add and install and Codex CLI's
      `codex plugin marketplace add sv-tmueller/orchestrai` then
      `codex plugin add orchestrai@orchestrai`. Distinguish plugin skills
      from repo workflow instructions. Preserve existing project rules
      and CI. Include the local guard preview, owner confirmation,
      per-machine marks, safe inbox sequence and shared-admin limitation.
- [x] Update `docs/milestone.md` to record the two trials, integrated
      plans, security deferral and local defaults. Keep it to one screen.
      Do not claim a merge or live enforcement in advance. Verify, commit,
      push and stop at the ledger.

## Lead release checks

Verify both plugins in isolated configurations. After review record
the outcome, test and push. Thomas authorized this release only. Verify
the target branches, fast-forward next without affecting local edits,
then open one ready PR from next to main. Check the reviewed head, full
suite and required checks. Merge with a merge commit and no bypass or
branch deletion. Verify parents, CI on main and the released installs.

## Outcome

Both tasks passed review. Seven new checks failed before the changes and
passed afterward. The full suite passed all 4,182 tests. Claude Code and
Codex installed the branch in isolated configurations. Both copies matched
the six source skills. Codex listed all six as enabled.

Thomas authorized the lead to integrate this release into next and merge
the checked milestone PR with a merge commit. The usual owner rule remains
in place for future plans. Shared admin credentials keep the guard advisory.

Deferred one stale reference in the legacy README section to docs/later.md.
At this commit the milestone PR, main CI and updates from released main
still await verification.
