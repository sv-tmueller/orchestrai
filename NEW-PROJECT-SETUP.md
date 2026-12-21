# New-project setup

Use local flow on a personally owned repo. Install OrchestrAI using the
[host commands](README.md#install) and enable Superpowers. Installing the
plugin leaves repository instructions alone.

## Adopt the installed workflow

Start from clean main when project rules permit the advisor. Invoke
`/orchestrai:tm-advisor` in Claude Code or select
`orchestrai:tm-advisor` in Codex. For a new personal repo, the advisor
verifies the origin, ownership and permission to create a branch. Review
and approve the exact proposed changes. Setup keeps existing project
rules, safe local files, any unique CLAUDE.md content and CI. It detects
test commands from the repository.

When neither dev nor next exists, the approved setup creates dev from
verified main. Never create both heads. If dev or next is already
configured, request an upgrade preview through the advisor. The preview
keeps that branch and shows the exact changes for the owner to approve.
Group previews for multiple repositories into one decision. Hold targets
with ambiguous heads, changed evidence or conflicting instructions.
The approved upgrade is staged on its own branch for adoption under the
repository rules. Open a fresh session to load changed instructions.

The verified integration branch opts in with
`- OrchestrAI workflow: autonomous-v1` under `## Local flow`. The first
milestone uses one explicit design approval for its plans, review and
integration. Release requires a separate decision on the exact pending
changes.

## Select the legacy local workflow

1. Bring the local flow and scope rules from [AGENTS.md](AGENTS.md) into the
   target repo’s AGENTS.md. Keep its existing project rules, commands, tests
   and CI. Move any unique project rules from CLAUDE.md into AGENTS.md before
   reducing CLAUDE.md to the single line `@AGENTS.md`.
2. Inspect applicable repository and user instructions on each host. When
   current rules prohibit the advisor, follow AGENTS.md manually. Ask the
   owner to approve any correction to those rules and start a fresh session
   after a change. Preserve unrelated instructions and project restrictions.
3. For a new setup, verify the remote has neither integration head, then
   create and publish the integration branch `dev` from the default branch
   with these literal bullets under `## Local flow`.

   ```markdown
   - Flow: local
   - Integration branch: dev
   ```

   Never create both heads. If the repo already uses `next` or `dev`,
   keep that verified branch and its matching declaration. Hold ambiguous
   setups. Use the [owner rollout](docs/operations/integration-branch-rollout.md)
   for any existing repository moving to `dev`.

   Write the goal, Done means and planned work in docs/milestone.md. Use
   docs/feedback.md for trial notes and docs/later.md for deferred ideas.
4. Start from clean main when current instructions allow the advisor.
   If older rules conflict with the verified branch, ask the owner to open
   that branch in a fresh session. Leave occupied worktrees untouched. If
   a restricted clone cannot track the integration branch, ask the owner
   to open a checkout that can. Handle a stale local `next` manually.
5. Work on plan branches. Approve the design and plan separately, try the
   reviewed build and merge kept plans into the integration branch.
   Release the milestone through one checked PR to main with a merge commit.

## Check and preview local protection

In Claude Code invoke `/orchestrai:tm-repo-guard` with no arguments to
check protection and local setup. In Codex select `orchestrai:tm-repo-guard`
from the `$` picker. Exclude organization-owned repositories from the
local guard.

Use `apply <owner>/<repo>` or `apply <owner>/<repo> --local` for the
same preview. Ask the owner to confirm the full preview, even for a
machine mark alone. After a fresh yes, use the exact preview token in
`--confirm <token>` and show the reread result. Run from the target
checkout with the helper script from the installed skill.

Local Apply protects the default branch, preserves existing CI requirements
and removes the obsolete `orchestrai/review` requirement. Keep merge
commits available for releases. Record a mark on each machine that
runs the guard. The mark records local setup. Protection and trusted
enrollment are checked separately.

For a trusted policy with an obsolete `full` entry, verify the
repository name, owner and ID before explicitly selecting `local` in
that policy. This is an owner decision. An existing machine mark
cannot enroll the repository.

The guard is advisory. With shared admin access it cannot isolate an
agent from the owner’s permissions. If a private repo lacks branch
protection on its GitHub plan, report that protection is unavailable,
stop Apply and preserve the repo’s visibility.

## Triage the inbox on request

Use `/orchestrai:tm-inbox` in Claude Code or pick `orchestrai:tm-inbox`
in Codex. Review the preview and hold ambiguous entries. Approve the exact
backlog lines before saving on a plan branch. Keep the private receipt.
After the owner integrates the branch, use the receipt on a separate request
to verify those lines at the current tip of the remote configured integration branch.
Show the verified branch and SHA and the eligible numbers. Obtain a separate yes
for that exact list before closing any issues.
