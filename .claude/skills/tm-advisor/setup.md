# Set up or preview adoption

Use `$plugin/tools/workflow-setup.mjs` from the target repository. Use
the advisor's fetch command first. If the repository or host prohibits
the advisor, honor that restriction before running commands.

```sh
node "$plugin/tools/workflow-setup.mjs" inspect
```

A fresh result means origin has neither integration head and its default
branch is verified main. A legacy result keeps its verified dev or next.
An autonomous-v1 result is already configured. Report unexpected or
ambiguous evidence and hold the target.

Before previewing a fresh setup or a requested legacy upgrade, verify
personal ownership and permission to create the setup branch. For
GitHub, check the authenticated identity against the personal owner of
the exact origin repository and verify write access. Verify directly
with the owner for a disposable local bare origin. Hold unverified or
organization-owned targets. Read current and pinned target instructions.
Hold conflicting instructions that would need a separate decision.

```sh
node "$plugin/tools/workflow-setup.mjs" preview "$verified_origin"
```

Show the origin, branch, pinned base and exact diff. For upgrades across
repositories, group the previews and held targets for a single decision.
Recheck ownership and permissions before applying. Use only the origin
and token for each explicitly approved diff.

```sh
node "$plugin/tools/workflow-setup.mjs" apply "$verified_origin" "$token"
```

Apply rechecks the preview and commits on an isolated setup branch. For
fresh setup it creates dev only if absent, then verifies the remote tip.
For an upgrade, it leaves an isolated worktree with the proposed commit
for adoption under the repository's existing integration rules. Report
changed or ambiguous targets and preserve the original checkout and any
setup work already recorded. Reload changed instructions in a fresh host
session before relying on them. Invoking advisor on a legacy repository
without an upgrade request continues the legacy flow.
