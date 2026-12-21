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

## Plan handoff

Write a new design on a dedicated design branch in its own worktree based
on the verified integration tip. Keep that checkout and the approved file
available for rechecks. Use a unique design path. Approval leaves main
and the integration branch untouched.

For the next confirmed plan in order, run:

```sh
node "$tool" plan-start <id> <owner> <plan>
```

Read `activePlan.worktree`, `activePlan.branch` and `activePlan.base` from
the result. The checkout receives the approved design and
`docs/milestones/<id>.md`. Include both in the first plan commits. Record
the returned base as `Review base:` in the plan. Follow project rules for
scoped plans, test-first development and the full applicable checks. Use
one developer per plan and an independent reviewer. Only fix findings
that break Done means, cause crashes or lose data. Stop for changed scope,
wrong direction or repeated check failure. The original approval covers
routine steps inside the approved scope.

Commit the plan's `## Outcome` with rulings, deferred findings and
anything unverified. Run the required suite and obtain an explicit passing
review for the final SHA, including the Outcome. Then run:

```sh
node "$tool" plan-finish <id> <owner> <plan> <reviewed-sha> <plan-file> pass
```

Supply the plan file path from the plan worktree root. The CLI checks the
active branch, unchanged design and manifest, clean worktrees, committed
Outcome and exact reviewed tip. It merges the reviewed tip and records
the merge. Use `status` after a pause to find the active plan. If it shows
`merging-plan`, repeat `plan-finish` with the recorded evidence after
checking ownership and worktree state. Hold uncertain locks and conflicts
for recovery. Only a session with every plan complete exposes
`completedTip` for integration.
