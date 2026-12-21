# Milestone session

Use the installed plugin's `.claude/tools/milestone.mjs` as `$tool`. Run
these commands from the same clone. Use a design path relative to the
original worktree root and lowercase, hyphen-separated milestone and plan
IDs. Name the plans in execution order.

After Thomas explicitly approves the exact design and its scope, run:

```sh
node "$tool" approve <id> <design-path> <plan>...
node "$tool" claim <id>
```

The approval pins the design bytes, origin, integration branch and starting
tip. The CLI returns the dedicated milestone worktree path. Keep the claim's
owner token available to the active worker across invocations. A second
claim fails while the token is active.

```sh
node "$tool" status <id>
node "$tool" pause <id> <owner>
```

Pause with the active token before handing off to another host. The next
host claims the milestone in the same clone and resumes the recorded step.
Fetch the configured origin if the verified tracking heads are stale. A
missing approval, changed design or target, unknown owner, or uncertain
operation lock requires a pause and recovery. Preserve the state and worktree.
