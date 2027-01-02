# OrchestrAI

OrchestrAI is the personal plugin of Thomas for his own repositories.
It gives six skills to Claude Code and Codex. A seventh skill is for Codex only.
GitHub holds all work. One change has one issue, one branch and one pull request to `main`.
Each repository has its rules in its AGENTS.md. [AGENTS.md](AGENTS.md) has the rules of this repository.

## Install

In Claude Code, run these commands:

```text
/plugin marketplace add sv-tmueller/orchestrai
/plugin install orchestrai@orchestrai
```

For Codex, run these commands in a shell:

```sh
codex plugin marketplace add sv-tmueller/orchestrai
codex plugin add orchestrai@orchestrai
```

Then add the flow to each repository. The [setup guide](NEW-PROJECT-SETUP.md) gives the steps.

## Use the flow

In the manual flow, Thomas starts each session. He uses a new session for each role.

1. **Plan:** start `tm-advisor` with an idea. It asks questions and shows the text of one issue.
2. **Approve:** Thomas approves the text. Then the issue gets the label `ready`.
3. **Build:** start `tm-developer` with the issue number. It makes the change and one pull request.
4. **Review:** start `tm-reviewer` with the same number. It corrects small defects.
5. **Merge:** the last session merges the pull request when each check is green.

An issue with `Review: no` has no review. Then the developer does the merge.
The section "Flow" in AGENTS.md has the full rules.

## Skills

- `tm-advisor` makes one issue from an idea.
  In Claude Code, type `/orchestrai:tm-advisor <idea>`.
  In Codex, select `orchestrai:tm-advisor` from the `$` list and give the idea.
- `tm-developer` starts the developer role for one issue.
  In Claude Code, type `/orchestrai:tm-developer <issue number>`.
  In Codex, select `orchestrai:tm-developer` and give the issue number.
- `tm-reviewer` starts the reviewer role for one issue. Use a new session.
  In Claude Code, type `/orchestrai:tm-reviewer <issue number>`.
  In Codex, select `orchestrai:tm-reviewer` and give the issue number.
- `tm-persistent` is for Codex only. Persistent mode is necessary.
  Approve the outcome, scope, limits and stop conditions of the project plan.
  Activate Persistent mode yourself. Then select `orchestrai:tm-persistent` from the `$` list and give the approved plan.
  The session starts the roles for that plan without separate approval of each issue.
  The repository must have the exception for `tm-persistent` in the section "Flow" of AGENTS.md.
- `tm-repo-guard` shows the branch protection of each repository. After a confirmation, it writes the protection of one repository.
  The guard is the branch protection on GitHub and nothing else.
- `tm-grill-me` asks questions to make a proposal clear.
- `tm-security-audit` gives security guidance. It does an audit only when Thomas tells it to do that.

## Read the token usage

The usage reader shows the tokens of one Claude Code session and an estimate of the cost.
The estimate uses the list prices of the API.
Go to the folder of the project. Then run the reader from the OrchestrAI folder with the session ID:

```sh
node /path/to/orchestrai/.claude/tools/token-usage.mjs --session <session-id>
```

If the session used a different Claude Code profile, set `CLAUDE_CONFIG_DIR`.
As an alternative, give the folder of the transcripts with `--project-dir <folder>`.

## License

> **Copyright (c) 2026 Thomas Mueller. All rights reserved.**
>
> This source code is published for demonstration and portfolio purposes only. No license is granted to use, copy, modify, merge, publish, distribute, sublicense, or sell any part of this software, in whole or in part, in any other project (public or private) without prior written permission from the copyright holder.
>
> Unauthorized reuse of any portion of this code constitutes copyright infringement and will be pursued accordingly.

### Third-party material

Two skills contain material with an MIT license:

- `.claude/skills/tm-grill-me/SKILL.md` is almost the same as its source in `mattpocock/skills`.
- `.claude/skills/tm-security-audit/` is a copy of `skills/security-audit/` from `cloudflare/security-audit-skill` at one commit.
  Its `SKILL.md` has a short header from this repository.

`THIRD_PARTY_NOTICES.md` has the source and the full license text of each project.
The MIT license is only for that material. The license above is for all other files.

Two documents use ideas from other projects, but they contain no copied files.
Each document names its source:

- `docs/research/2026-07-04-awesome-claude-agents-adoption.md` uses `vijaythecoder/awesome-claude-agents`.
- `docs/team-architecture.md` uses a diagram idea from `owainlewis/youtube-tutorials`.
