# Run the adopted workflow

This is the execution handoff from advisor. Use the verified
`autonomous-v1` target, the trusted installed `$plugin` directory and the
repository instructions. Read instructions in each worktree before using
it. Follow stricter project and host rules. Hold unsafe operations,
missing approval or ownership, and conflicting evidence.

## Start or resume

On a blank request, find recorded IDs in `orchestrai/milestones` under the
path from `git rev-parse --path-format=absolute --git-common-dir`. Treat
directory names as data. Use the `status` command in [session.md](session.md)
for each relevant ID. Read its worktree, step and active plan. If several
milestones match and the request gives no way to choose, ask which to resume.
A claimed milestone can continue with its active token in the original
session. If another worker owns it or the token is uncertain, hold it and
report what evidence is missing. Never start a duplicate worker.

On a blank request also run `node "$plugin/tools/advisor-preflight.mjs" <sha>`
from the repository root with the pinned integration `<sha>`. If it fails,
stop and report the error. An empty `sessions` means zero sessions and
nothing to resume. Show the three legacy groups. Stale records are
note edits in docs/milestone.md, not work. Show each `reviewedUnmerged` entry as
"reviewed, unmerged: confirm disposition". For other unmerged branches the
report says nothing about activity and names an ambiguous plan match as
such. The sweep never blocks. Thomas decides.

For a new idea, read the current milestone notes and any feedback and
deferred work. Agree on where the idea belongs. Use Superpowers
brainstorming in a dedicated design worktree from the verified integration
tip. Write a milestone design with Done means, Not now and an ordered
list of plans of one to three human hours each. For project-sized designs
get a fresh builder check and resolve open questions. Show the exact
design and seek explicit design approval. No file or Git commit grants
approval. After Thomas approves, record it and claim the milestone using
[session.md](session.md). A wider scope needs a new explicit decision.

## Execute and integrate

Use the verified session state to continue the next unfinished command in
[session.md](session.md). Resume an active plan in its recorded worktree
and ledger. Reuse recorded evidence and recheck any interrupted step
before repeating it. Follow the project rules for writing-plans, native
executing-plans, test-first execution and independent review. The design
approval covers routine steps through integration. Review the exact
completed plan SHA with its Outcome. Merge a passing plan using the
session command and continue in order. Preserve a stopped plan on wrong
direction, missing evidence or repeated check failure. Pause an idle claim
with its owner token before handing work to another host.

When every plan is complete, use [integration.md](integration.md) and
the full applicable project checks. After an interrupted integration, use
the same command so its recorded candidate can be verified before retrying.
Keep advancing independent milestones whose evidence still permits work.

## Complete and release

Once remote integration is verified, use [completion.md](completion.md)
to report changes, checks, elapsed time, usage and dated API estimates.
Report missing data explicitly. Use the release preview to show all
pending changes and any running milestones excluded. The release
decision covers only the exact preview. After explicit approval, follow
the checked milestone PR and merge-commit verification in the completion
guide. If the preview changed, show the updated scope and ask again.
