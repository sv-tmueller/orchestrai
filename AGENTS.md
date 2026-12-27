# AGENTS.md

OrchestrAI is Thomas’s personal orchestration plugin for his own repos.
In Claude Code invoke `/orchestrai:tm-advisor`. In Codex select
`orchestrai:tm-advisor`. Start with a blank request or an idea.
Thomas can also use the local flow below directly on either host. Start
from clean main when current instructions allow it. If older instructions
conflict, open the verified integration branch in a fresh session with
Thomas's agreement. Follow the manual flow if advisor use is prohibited.

## Local flow

- Flow: local
- Integration branch: dev
- OrchestrAI workflow: autonomous-v1

Use the installed OrchestrAI workflow for new milestones. Thomas approves
the design once. Run plans in order within each milestone, review and test,
then integrate verified milestones into dev one at a time. Ask Thomas before
releasing the exact pending changes to main through a checked milestone PR
with a merge commit. Never push directly to main. Keep in-flight legacy
plans on their original rules.

Use Superpowers brainstorming, writing-plans and Native executing-plans.
Keep plans to 1 to 3 human hours. Record the starting SHA as `Review base:`.
Commit designs in docs/superpowers/specs/ and plans in docs/superpowers/plans/.
Use the plugin's milestone and plan worktrees.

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
- Read GitHub issues only when Thomas requests inbox triage. Preview, hold uncertain items, and get approval for exact backlog lines before saving. After integration into the remote integration branch, preview eligible numbers and confirm before closing that exact list on a separate request.
- Notes from trying the build live in docs/feedback.md; read it before proposing work.

Read docs/milestones/<id>.md or the legacy docs/milestone.md before
proposing work. Agree whether an idea belongs here, in docs/later.md or
in a new milestone.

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

## Useful commands

```bash
npm test
```

Run the zero-dependency Node suite before committing. This repo has no
application runtime, installation step, typecheck or lint.

## Guardrails

- Architecture decisions in docs/architecture/ are locked unless revisited.
  See docs/operations/ for operational rules. Keep in-scope docs aligned with code.
- Change shared machinery here first and distribute it through the plugin.
- Use the `tm-` prefix for skills and new project commands.
- A file with a line-cap test (today the advisor skill) is paid for, not squeezed. A change that adds lines
  to one has a `Pays with:` bullet in its Approach. The bullet names the rule
  the change deletes, or the text a script replaces. Moving text to a
  reference file is not payment. Nobody rewords a rule the issue does not name
  to make room. A seat that cannot fit the change reports `NEEDS_CONTEXT` with
  the line arithmetic. Raising a cap is the owner's decision. Reasons:
  `docs/superpowers/specs/2026-12-13-line-cap-payment-design.md`.

- Use conventional commits (feat, fix, chore, docs, test, refactor, perf,
  build, ci). Use lowercase imperative subjects without a period. Explain why in the body.
- Write the failing test first for logic with a right answer. Use saved
  fixtures for integrations. Run applicable e2e locally before pushing full-stack changes.
- Run checks locally first and the full suite before merge, including applicable e2e.
  Keep existing CI and required checks. Run CI e2e only for ready PRs and pushes
  to main. Use cheaper checks on drafts. Set job timeouts and workflow concurrency
  with cancel-in-progress. Fix CI cost in the workflow. Keep private repos private.
- Never bypass hooks or introduce an undeclared dependency. Explain new dependencies
  in the milestone PR. Never push directly to main.
- Write new text in ASD-STE100 Simplified Technical English. Obey `docs/writing-guide.md`.
  This rule is for rules, guides, skills, templates, issue text, pull request text,
  commit text and reports. It is not for code, names, commands, quoted text, files from
  other projects and old documents. Do not use em dashes.
- Write a comment in code only to tell why the code is necessary, if that is not clear.
  Let the code show what it does.
- Leave the plugin version unset in both manifests. Claude Code uses the
  commit to identify an update.
