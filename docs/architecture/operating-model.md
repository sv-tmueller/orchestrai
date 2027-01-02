# Operating model

This is a locked architecture decision. Only Thomas can open it again.

OrchestrAI is the personal plugin of Thomas for his own repositories.
Each repository has its rules in its AGENTS.md. [AGENTS.md](../../AGENTS.md) has the rules of this repository.
The rules name no vendor, no model and no agent tool.

## Source of truth

GitHub holds all work: issues, branches and pull requests. No work state stays on one computer.
One issue gives one branch, one worktree and one pull request to `main`.

## Flow

The flow has three parts: plan, build and merge. A review comes before the merge if the issue does not say `Review: no`.

- **Plan:** the plan session writes the issue. Thomas approves it one time. The label `ready` is the mark of that approval.
- **Build:** the developer builds to "Done means" and writes the tested commit and each result in the pull request.
- **Review:** a new session examines the change. It corrects small defects in one round.
- **Merge:** the last session merges the tested commit when each check is green. No second approval is necessary.

Thomas starts each session. He selects the tool, the model and the effort.
If a session cannot continue, it writes one comment on GitHub and tells Thomas.

The section "Flow" in AGENTS.md has the full rules. `.claude/skills/tm-advisor/flow.md` has the same text for other repositories.
A test compares the two texts.

## Skills

- `tm-advisor` makes one issue from an idea of Thomas. It adds the label `ready` after his approval.
- `tm-developer` starts the developer role for one issue.
- `tm-reviewer` starts the reviewer role for one issue.
- `tm-persistent` uses the exception in [the flow](../../AGENTS.md#flow) for issue approval and session starts under an approved project plan.
- `tm-repo-guard` examines the branch protection. After a confirmation, it can set the protection.
- `tm-grill-me` asks questions to make a proposal clear.
- `tm-security-audit` gives security guidance. It does an audit only when Thomas tells it to do that.

The [README](../../README.md) gives the command of each role. The [setup guide](../../NEW-PROJECT-SETUP.md) tells how to add the flow to a repository.
