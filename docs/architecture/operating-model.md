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

## Workflow

The verified integration branch selects the workflow in AGENTS.md. With
`- OrchestrAI workflow: autonomous-v1` under `## Local flow`, advisor
hands off to the separate installed workflow after checking repository
rules and target evidence. A milestone design approval pins the scope,
repository and target. Independent milestone worktrees and exclusive
claims preserve each milestone's progress through interruptions.

Each reviewed plan merges into its own milestone. Integration serializes
across the repository and runs the full project suite on a candidate
built from the latest verified integration tip. The completion report
covers verified changes, checks, elapsed time and measured usage.
Release needs explicit approval of the full pending range pinned to main
and integration. The workflow opens one checked milestone PR and
verifies the merge commit.

Legacy repositories use separate design and plan approvals. After
review, Thomas tries the build and decides whether to keep it. Thomas
integrates kept plans and authorizes one checked milestone PR from
integration to main. Merge that PR with a merge commit.

Each repo declares one remote integration branch. New setups use `dev`
and existing repositories can continue to use `next`. Clean main is an
entry point where the current instructions permit it. The owner runs
[cutover and released plan cleanup](../operations/integration-branch-rollout.md)
as separate decisions after release.

[Repository rules](../../AGENTS.md) define this repository’s execution and
review steps. [Installation and use](../../README.md) covers both hosts.
