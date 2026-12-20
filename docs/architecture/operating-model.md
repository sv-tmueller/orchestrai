# Operating model

This is a living architecture decision. Revisit it with Thomas before
changing it.

OrchestrAI is Thomas’s personal plugin for his own repositories. Start
with `/orchestrai:tm-advisor` in Claude Code or select
`orchestrai:tm-advisor` in Codex. Both hosts use the same plugin directory.

Each repository owns its project rules in AGENTS.md. Claude Code reads
them through CLAUDE.md. Follow the project’s own rules on the current
checkout. If they prohibit the advisor, use AGENTS.md for the manual flow.
See the [setup guide](../../NEW-PROJECT-SETUP.md) for adoption.

The plugin provides five skills.

- `tm-advisor` starts or resumes local milestone work from a blank request
  or an idea.
- `tm-inbox` reviews GitHub issues only when Thomas asks.
- `tm-repo-guard` checks protection and offers a confirmed local setup for
  eligible personal repositories. Its decisions are advisory.
- `tm-grill-me` asks questions to clarify a proposal.
- `tm-security-audit` gives security guidance and runs an audit on explicit
  request.

Use repository notes and Git history to find the next decision. Agree
on the outcome, then get approval first for the design and separately
for the plan. Work on a plan branch from the integration branch. After review, Thomas tries
the build and decides whether to keep it. Thomas integrates kept plans
into the integration branch and authorizes one checked milestone PR from
that branch to main.
Merge that PR with a merge commit.

Each repo declares one remote integration branch. New setups use `dev`
and existing repositories can continue to use `next`. Clean main is an
entry point where the current instructions permit it. The owner runs
[cutover and released plan cleanup](../operations/integration-branch-rollout.md)
as separate decisions after release.

[Repository rules](../../AGENTS.md) define this repository’s execution and
review steps. [Installation and use](../../README.md) covers both hosts.
