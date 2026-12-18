# AGENTS.md

Orientation for every agent working in this repo, on any harness, whether it
runs as the lead or as a worker seat. Claude Code reads this file through an
import in `CLAUDE.md`; other harnesses read it directly. The file uses no `@`
import syntax, so it names the one doc that completes it,
`.claude/process-core.md` (see Guardrails).

## What this repo is

orchestrai is a personal AI-team-orchestrator plugin, applied across the
user's own repos. It is not a template for spinning up new, unrelated
projects; see `docs/architecture/operating-model.md` for that identity
decision and the README for the user-facing pitch.

## Where decisions live

Read these before proposing changes that touch their area:

- `docs/architecture/` - stack and policy decisions, the data model, the domain
  math. Locked unless explicitly revisited.
- `docs/operations/` - how to run, deploy, and operate the system: environments,
  CI/CD, runbooks, secrets policy.
- `docs/plans/` - implementation plans, one per task as `<issue-number>-<slug>.md`.
- `docs/superpowers/specs/` - approved designs from brainstorming, as
  `YYYY-MM-DD-<topic>-design.md`.

When code and a doc disagree, the code wins and the doc is corrected in the same PR.

## Code style

Follow the "Writing style" section in `.claude/process-core.md` for commits,
PRs, docs, and comments. The JS in this repo follows the zero-dependency test
style (see "Useful commands").

## Repo layout

```
docs/
  architecture/      stack and policy decisions, data model, domain math;
                       also dated codebase maps
  operations/        run/deploy/operate: environments, CI/CD, runbooks
  plans/             implementation plans, <issue-number>-<slug>.md
  reviews/           dated codebase-review reports
  superpowers/specs/ approved designs, YYYY-MM-DD-<topic>-design.md
  team-architecture.md  flat-star agent-team diagrams and rationale
```

`.claude/` holds the team machinery (agents, skills, adapters, and the unit
tests under `workflows/`) and the process docs; the README says which hosts
run the team.
`.claude/process-core.md` is normative for every seat (see Guardrails).

## Useful commands

```bash
npm test          # unit tests (node:vm, zero deps); run before commit
# gh issue create
# gh pr create --draft
```

`npm test` runs the unit tests with Node's built-in test runner. There are zero
runtime dependencies and no application runtime, so install, dev, typecheck,
and lint are N/A.

## Guardrails

Read `.claude/process-core.md` in full unless your harness has already loaded
it (a Claude Code session has, through `CLAUDE.md`). It covers issues and
branches, sizing, planning, commits, tests, CI cost policy, writing style, and
the neutral what-not-to-do rules (no direct push to `main`, full check suite
before merge, no `--no-verify`, no undeclared dependency). It applies to every
seat unchanged.

- `.claude/` changes are template-first: this repo (sv-tmueller/orchestrai)
  is the template. Machinery changes land here and propagate to other repos
  through the plugin, never as one-off forks in consumer repos.
- A file with a line-cap test (today the kickoff skill, the advisor skill and
  `.claude/team-guide.md`) is paid for, not squeezed. A change that adds lines
  to one has a `Pays with:` bullet in its Approach. The bullet names the rule
  the change deletes, or the text a script replaces. Moving text to a
  reference file is not payment. Nobody rewords a rule the issue does not name
  to make room. A seat that cannot fit the change reports `NEEDS_CONTEXT` with
  the line arithmetic. Raising a cap is the owner's decision. Reasons:
  `docs/superpowers/specs/2026-12-13-line-cap-payment-design.md`.

## Local flow

- Flow: local
- Integration branch: next

These rules run the local flow rework and every plan on `next` (brief:
`docs/superpowers/specs/2026-12-18-local-flow-rework-brief.md`). For that work
they win over `.claude/process-core.md` and `.claude/team-guide.md` wherever
the two disagree: the unit of work is a plan file, not a GitHub issue, and
`/tm-advisor` and `/tm-kickoff` are not used.

Local flow rules:

- Execute plans with superpowers:executing-plans, never subagent-driven-development.
- Cut each plan branch from the integration branch before the design file is committed. Design, plan, code and "## Outcome" are all committed on the plan branch. Write the branch's start commit into the plan as "Review base:".
- A plan is at most about one of the old size:M issues (1 to 3 human hours). Split a bigger idea into plans before the first one starts.
- Models: the session's model is the higher tier. Dispatch the builder check and the reviewer on it. Dispatch the developer one tier lower (Fable to Opus, Opus to Sonnet). Never dispatch anything on a model above the session's.
- Effort: medium for the session and every sub-agent.
- Developer, reviewer and builder check are general-purpose sub-agents. Never use the agent types named developer or reviewer: they belong to the old flow.
- The developer sub-agent executes the whole plan with superpowers:executing-plans. One developer run per plan, never one per task. More than one developer only for "Parallel groups" that Thomas confirmed in the plan: at most three, disjoint files, one worktree each, merged by the reviewer.
- The developer stops after the last task's ledger line and reports. It does not run the final review, the fix pass, the ledger cleanup or superpowers:finishing-a-development-branch.
- The reviewer may edit. It fixes findings that pass the gate below itself, each with a failing-then-passing test, commits them, and runs the check suite once at the end. It does not refactor, rename, or restyle.
- Wrong direction: if the build does not do what "Done means" asks, or a fix would mean rewriting a task, the reviewer fixes nothing, reports, and stops. Thomas decides.
- The reviewer's report lists every fix with its test, and everything it left alone.
- The final review covers Review base..HEAD only.
- Push the plan branch to origin after each completed task. It is not a shared branch.
- At finish: keep the plan branch and push it. No PR. Do not show the finish menu.
- Before deleting the ledger: append "## Outcome" to the plan file (rulings, deferred minors, not verified) and commit it.
- Never push or merge to main or to the integration branch. Thomas merges kept plans into the integration branch. main changes only by the milestone PR.
- The milestone PR is merged with a merge commit, never squash or rebase.
- GitHub issues are an inbox, not work. Read them only when Thomas says so, then copy each open one to docs/later.md as one line and close it.
- Notes from trying the build live in docs/feedback.md; read it before proposing work.
- docs/milestone.md names the current milestone, its "Done means", and its plans. Read it before proposing work; say whether a new idea belongs to it, to docs/later.md, or to the next milestone.

Scope rules:

- Every design states "Done means" (a short checklist) and "Not now" (what is left out on purpose).
- Build to "Done means" and stop. Do not improve beyond it.
- Anything noticed on the way that "Done means" does not need goes to docs/later.md as one line and is not worked on in this plan.
- Tests: write the tests "Done means" needs. No tests for cases outside it.
- Docs: write the docs "Done means" needs. Do not correct or extend other docs in this plan; note them in docs/later.md.
- Review Focus in a plan: at most two lines, only for crashes or lost data.
- In the final review, only findings that break "Done means", crash, or lose data enter the fix pass. Everything else goes to docs/later.md. Do not re-grade other findings upward.
- A ruling may narrow the work or keep it the same size. A ruling that would widen it is a stop: report and ask.
- If the same check fails after two fix attempts, stop and report instead of digging.
