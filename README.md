# OrchestrAI

Thomas uses OrchestrAI to build changes in personal repositories with Claude Code
or Codex. Both hosts read the same local workflow in [AGENTS.md](AGENTS.md).
The plugin supplies skills. The target repository selects the workflow.

## Install

In Claude Code run:

```text
/plugin marketplace add sv-tmueller/orchestrai
/plugin install orchestrai@orchestrai
```

In a shell with Codex CLI run:

```sh
codex plugin marketplace add sv-tmueller/orchestrai
codex plugin add orchestrai@orchestrai
```

Enable Superpowers on the host for brainstorming, writing-plans and
executing-plans. Follow the [personal project setup](NEW-PROJECT-SETUP.md)
to select local flow and preview guard changes.

## Start or resume work

In Claude Code invoke `/orchestrai:tm-advisor`. In Codex select
`orchestrai:tm-advisor` from the `$` picker. Start from clean `main` when project rules allow it.
Use a blank request
or an idea, or ask to resume an existing plan. The advisor reads the
repository rules, milestone and Git state, then gives the branch, goal,
last verified step and next decision. If the project prohibits the
advisor, follow AGENTS.md manually.

A verified integration branch opts into the adopted workflow with
`- OrchestrAI workflow: autonomous-v1` under `## Local flow`. The advisor
hands off to the installed workflow. Approving the milestone design
covers routine plan execution, review and integration. Each milestone
keeps its own worktree so work can resume after an interruption. When
integration is verified, the workflow reports the result and shows the
full pending release for a separate decision pinned to both branch tips.

Legacy repositories use the following flow.

1. Agree on the change and branch from the integration branch before committing a design.
   The owner approves the design, then approves the plan separately.
2. Execute the plan, run the checks and review the result. Record the outcome
   on the plan branch.
3. The owner tries the reviewed build, decides whether to keep it and
   integrates kept plans into the integration branch. After the owner authorizes release,
   open one milestone PR from the integration branch to `main`, wait for the full suite and
   required checks to pass, and merge with a merge commit.

In a legacy repository, show an obvious low-risk edit for exact approval
before making it on its own branch. Verify, push the branch and report.

Existing repositories can keep `next`. New setups use `dev`. Each
repository has exactly one integration branch. The owner approves any
cutover and released plan branch cleanup separately. See the
[integration branch rollout](docs/operations/integration-branch-rollout.md).

## Skills

- `tm-advisor` starts or resumes local work.
- `tm-developer` starts the developer role for one issue.
  In Claude Code, type `/orchestrai:tm-developer <issue number>`.
  In Codex, select `orchestrai:tm-developer` and give the issue number.
- `tm-reviewer` starts the reviewer role for one issue. Use a new session.
  In Claude Code, type `/orchestrai:tm-reviewer <issue number>`.
  In Codex, select `orchestrai:tm-reviewer` and give the issue number.
- `tm-inbox` triages issues on request and asks separately before closing
  issues that are accounted for on the verified remote integration branch.
- `tm-repo-guard` checks protection and previews local setup. The owner
  confirms changes. Guard decisions are advisory.
- `tm-grill-me` clarifies a proposal through questions.
- `tm-security-audit` gives security guidance and runs an audit on explicit
  request.

## Read Claude Code usage manually

From the target project checkout, run the usage reader from the OrchestrAI
checkout. Pass the session ID you want to inspect.

```sh
node /path/to/orchestrai/.claude/tools/token-usage.mjs --session <session-id>
```

Set `CLAUDE_CONFIG_DIR` if that session used a separate Claude Code profile,
or pass `--project-dir <transcript-directory>` to select the transcript
directory. The report shows observed tokens and API list-price estimates.

## License

**Copyright (c) 2026 Thomas Mueller. All rights reserved.**

This source code is published for demonstration and portfolio purposes only. No license is granted to use, copy, modify, merge, publish, distribute, sublicense, or sell any part of this software, in whole or in part, in any other project (public or private) without prior written permission from the copyright holder.

Unauthorized reuse of any portion of this code constitutes copyright infringement and will be pursued accordingly.

### Third-party material

Two skills carry their own MIT attribution because they come from
MIT-licensed sources: `.claude/skills/tm-grill-me/SKILL.md` (near-verbatim,
from `mattpocock/skills`) and `.claude/skills/tm-security-audit/` (a verbatim
copy of `skills/security-audit/` from `cloudflare/security-audit-skill` at a
pinned commit, with a short orchestrai header in its `SKILL.md`). The
attribution and each source project's full MIT license text are in
`THIRD_PARTY_NOTICES.md`. This does not change the license of the rest of the
repo above; it is a normal mixed-license pattern where MIT-licensed material
from other projects keeps its own attribution inside an otherwise
all-rights-reserved codebase.

The research on `vijaythecoder/awesome-claude-agents`
(`docs/research/2026-07-04-awesome-claude-agents-adoption.md`) and the
flat-star diagram credit to `owainlewis/youtube-tutorials`
(`docs/team-architecture.md`) use only ideas and observations from those
sources, not file copies, so no attribution is required for them beyond the
credit already given in place.
