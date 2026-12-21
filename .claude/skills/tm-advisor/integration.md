# Integrate a completed milestone

Run from the original repository. Use the milestone ID and the owner token
from the current claim. Supply the trusted project checks as a single
program and its arguments. For multiple checks, use the project's existing
entry point that runs the full suite.

```bash
node "$plugin/.claude/tools/integration-candidate.mjs" integrate "$id" "$owner" -- npm test
```

The command holds a repository-wide lock across linked worktrees. It
fetches origin, verifies the approved target and builds a detached merge of
the latest integration tip and completed milestone. Checks run inside that
checkout without a shell. The candidate must be clean before and after
checks. If the integration tip moves, the command rebuilds and reruns the
checks. The command stops after three candidates if the tip keeps moving.

Success reports the source, tested merge, integration base and verified
remote tip. The command preserves branches and removes only clean and idle
workflow worktrees it can prove it owns. The output lists any worktrees it
could not remove. Keep output files outside the candidate checkout.

For a conflict or failed check, inspect the retained candidate and the
reported output first. Retry once the cause is resolved. A fresh candidate
gets fresh checks. If push or verification was interrupted, run the same
command again. It checks whether the remote already contains the recorded
passing candidate before attempting another merge or check run.

An interrupted process may leave an integration or milestone operation
lock under the common Git directory. Before clearing either lock, verify
that the responsible process and its checks or Git child processes have
exited. If ownership is uncertain, leave the lock in place and report it.
If branch protection rejects the push, follow the repository's rules and
report the hold.
