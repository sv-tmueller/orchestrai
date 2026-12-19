# Light flow

> **Historical.** See the [current operating model](operating-model.md).

The one flow the Claude skills (`tm-advisor`, `tm-kickoff`) and the Hermes
driver (`hermes-pipeline.mjs`) both follow. Design:
`docs/superpowers/specs/2026-11-25-light-orchestrator-design.md`.

Per package: a developer, then a reviewer only for bigger or risky work. The
plan lives once, in the issue body. Labels used: `size:*`, `in-progress`,
`needs-human`. Nothing else.

## Advisor

1. Refine the need with the user (`/tm-grill-me` stays available).
2. Propose a batch of up to 6 issues, each sized `S` or `M`, each body written
   to the template below. Split `L` and `XL` before proposing.
3. One sign-off: dispatch, or file only.
4. File the issues. Dispatch runs the kickoff flow on them.

The batch tracking issue (`Batch: <slug>`) holds the contract, the decision
log and the final report. A dropped advisor session resumes from it.

## Issue body

The body is the plan. No other plan is written.

```
## What to build
<the need, in a few sentences>

## Approach
<a few bullets: the approach, the files expected to change, the
verification step, a `Must not break:` bullet (the one thing, and its check)>

## Acceptance criteria
- [ ] ...

## Non-goals
- ...
```

A hand-filed issue with no `## Approach` section gets a comment from the lead
with the same bullets. The lead never dispatches a developer with no plan.

## Kickoff

Up to 3 packages run at once. When one finishes, the next queued one starts. A
package sharing a non-test file with a running one waits until that one has
merged, parked, or is left for a human merge (test files do not count). The lead
sizes an unsized issue itself; only L and XL go to the architect. A blocked
issue starts in the same run once its blocker merges. Per issue:

1. Label `in-progress`. Dispatch the developer with the issue number. Where the
   repo's check suite starts a server, every developer and reviewer dispatch
   names a port (`20000 + <issue number>`) and a log name (`check-<issue>.log`)
   of the package's own. A report with a `STATUS:` or `VERDICT:` line is final,
   even when the harness says the seat is still waiting on background work.
2. The developer works in its own worktree with TDD, runs the full check suite,
   pushes, opens a draft PR, and reports `STATUS`, `PR`, `CHECKS`, `NOTES`.
3. Run the review gate (next section).
4. Reviewer verdict. `APPROVE`: ship. `CHANGES_REQUESTED`: fix round 1 resumes
   the package's developer seat with the must-fix findings; a fresh developer
   takes round 2, and round 1 with no seat id (a dropped session), a failed
   send, or still no `STATUS:` report after one ask (the same round). Then a
   scoped re-review (the open findings plus the fix diff, full suite). At most 2
   fix rounds, then park as `needs-human`. A reviewer at its usage limit reruns
   once on Sonnet; its `APPROVE` ships.
5. Ship: mark the PR ready, queue auto merge where the gate allows it (see
   "Merge gate"), remove `in-progress`. At wave end, first stop the processes
   running in this wave's worktrees (only those under
   `.claude/worktrees/agent-*`, never the main worktree; `readlink
   /proc/<pid>/cwd` on Linux, `lsof -a -d cwd -p <pid>` on macOS), by process
   id, never by name pattern. A clean wave worktree with HEAD on origin
   still `locked` after the sweep is unlocked. Then prune: remove every
   `.claude/worktrees/agent-*` worktree whose HEAD is on origin and that has no
   uncommitted changes, without force (skill, section 6).

A developer who disputes a finding: on Claude the lead settles it, asking the
architect when unsure; the Hermes driver parks the package as `needs-human`.

Should-fix and nit findings go in the review comment on the PR and are not
carried further. The reviewer never files follow-up issues. The lead files one
only for a real bug found outside the PR's scope.

## Review gate

A reviewer runs when any of these holds:

- the issue is `size:M` or larger;
- the diff touches `.claude/agents`, `.claude/skills`, `.claude/workflows`,
  `.github/workflows`, or a dependency manifest or lockfile;
- the developer reported `DONE_WITH_CONCERNS`.

Otherwise the lead checks the developer's `CHECKS` line. A command that did not
exit 0 sends the package back as a fix round (same seat rule as Kickoff step 4;
it counts toward the cap), with a PR comment `Fix round <k>: red checks`.
Otherwise the lead notes in a PR comment that review was not required. The
reviewer always runs the check suite once itself.

## Merge gate

The default branch requires the CI checks plus `orchestrai/review`. It never
requires `orchestrai/test` (no tester earns it) or an up to date PR.

- The reviewer's `CHECKS` line starts with the head SHA it tested. After
  `APPROVE`, the lead posts `orchestrai/review` = `success` on that SHA with
  one `gh api` call, only when the SHA equals the PR head. If the head moved,
  the reviewer runs again on the new head.
- When the gate skipped the reviewer, the lead posts the same status on the PR
  head after its own `CHECKS` check, described `not required (size S)`.
- The lead does not wait for CI before posting. Auto merge waits for every
  required context, CI included.
- Auto merge is queued only when `allow_auto_merge` is true and the default
  branch is protected (classic protection or a ruleset); on an unprotected
  branch `--auto` merges before CI. Otherwise the PR is marked ready and
  reported as waiting for a human merge.
- A queued PR whose `mergeStateStatus` is `DIRTY` goes to a developer dispatch
  to merge main and resolve, then the review gate runs again.

## Resume

From GitHub state only, with no other rules:

- `in-progress` and no PR: restart the developer. Find the open PR whose
  `closingIssuesReferences` names the issue. Do not search the body text: it
  also matches a PR that only mentions the number.
- A PR and no review comment: run the review gate, also on an S issue.
- A review comment: continue from its verdict.

Rounds used, in every case: the `CHANGES_REQUESTED` review comments plus the
`Fix round <k>: red checks` comments, against the cap of 2.

## Not in this flow

No architect stage, no tester stage, no plan-status blocks, no `phase:*`,
`track:*`, `runner*`, `run:*` or `claimed:*` labels, no ship-decision script,
no repair pass beyond the conflict rule, no remote stage dispatch. The architect
is on demand only, to split an `L` issue or settle a developer and reviewer
dispute. The run-end overview is per-seat tokens and API list price (`token-usage.mjs`).
