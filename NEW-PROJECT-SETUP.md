# New-project setup

This guide adds the flow to a repository that Thomas owns.
Install the plugin first. The [README](README.md#install) gives the commands.
The installation changes no repository.
Do not use this guide for a repository of an organization.

## Add the flow

1. Make a branch from `origin/main` in its own worktree.
2. If the repository has no AGENTS.md, make one.
3. Move the project rules from CLAUDE.md into AGENTS.md. Do not lose a rule.
4. Make CLAUDE.md the one line `@AGENTS.md`.
5. Add the section `## Flow` to AGENTS.md. Copy it from [flow.md](.claude/skills/tm-advisor/flow.md) with no change.
6. Write the test command and the names of the checks in AGENTS.md. If there are none, write that.
7. Copy the [issue template](.github/ISSUE_TEMPLATE/plan.md) and the [pull request template](.github/pull_request_template.md) into `.github/`.
8. Make the label `ready`: `gh label create ready`.
9. Open a pull request to `main`. Thomas approves this first change, because the flow is not on `main`.

Keep the project rules, the tests and the CI of the repository.
If a project rule is different from the flow, ask Thomas which rule stays.

`tm-advisor` also shows the text of `flow.md` if AGENTS.md on `main` has no flow section.
It does not write to that repository.

After the merge, start a new session. Then start `tm-advisor` with the first idea.

## Set the branch protection

The guard is the branch protection on GitHub and nothing else.
`tm-repo-guard` has two functions: Check reads the protection, and Apply writes it.

In Claude Code, type `/orchestrai:tm-repo-guard`. In Codex, select `orchestrai:tm-repo-guard` from the `$` list.
With no argument, it reads the protection of the repositories and changes nothing.

1. Go to the folder of the repository.
2. Start the skill with `apply <owner>/<repo>`. It shows a preview.
3. Read the full preview. Tell the session "yes" only if the preview is correct.
4. The session runs the command again with `--confirm <token>`. The token is from that preview.
5. Read the result. The skill reads the protection again and shows it.

The command does these things:

- It protects the default branch and keeps the required checks that exist.
- If the repository has no rule, it uses the checks of one pull request as the required checks.
  This is the newest pull request that is not a draft and has only completed checks.
- With a required check, the rule accepts only an up-to-date branch. GitHub refuses a merge if `main` has commits that the branch does not have.
- It adds no required check and no up-to-date requirement to a rule that has no required checks.
- It removes the old required check `orchestrai/review`.

The guard has these limits:

- An agent with the admin access of Thomas can change the protection. The guard cannot stop that.
- For some private repositories, GitHub does not give branch protection. Then the command stops and changes nothing.
- Do not make a private repository public to get the protection.
