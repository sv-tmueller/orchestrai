# Independent review of the review-fixes design

Reviewed 2026-12-27 at `6f0b4c8` on `docs/review-fixes-design`.

I read both documents with `git show`. The commit adds only these files
to `444ef4c`.

- `6f0b4c8:docs/reviews/2026-12-22-codebase-review.md`
- `6f0b4c8:docs/superpowers/specs/2026-12-22-review-fixes-design.md`

All reproductions used temporary repositories and local remotes.

## Verdict

**Revise before approval.** All eight findings hold. Fix 1 and 2 before
wider adoption. The cleanup exception in finding 2 could delete ignored
files on a retry. I also reproduced a separate false pass when a candidate
loaded a dependency from the primary checkout.

On macOS with Node 22.23.2, `npm test` passed 3,067 of 3,068 tests.
The installed-layout test failed while parsing empty output from the first
milestone approval. With a symlink-free `TMPDIR`, all five tests in
`workflow-entry.test.mjs` passed.

## 1. Findings and severity

| Finding | Rating | Independent evidence |
| --- | --- | --- |
| 1. Symlinked entry points | High | All seven tools exited 1 with diagnostics through real paths and silently exited 0 through a symlink. This includes integration-branch and inbox. |
| 2. Ignored check output | High | A passing check wrote and loaded an ignored `node_modules/a/index.js`. Ordinary Git status was clean. Status with `--ignored` listed the directory. Integration refused. A clean retry succeeded. |
| 3. Finished milestones | Medium | After removing the design worktree, both `status` and repeated `integrate` failed with `spawnSync git ENOENT`. Preflight still listed the integrated ID in `sessions`. |
| 4. Failed approval | Medium | A conflicting branch blocked approval. After deleting the branch, retry failed with `EEXIST`. Preflight listed the empty directory. |
| 5. Missing prices | Medium | The shared price function returned `null` for both 5.6 IDs. Token usage and completion use that function. |
| 6. Matching push | Low while disconnected | `decide` allowed `git push origin :` and `git push origin feat :` and denied an explicit main push. Both allowed forms included main in Git dry-runs against a bare remote. Fix before enabling enforcement. |
| 7. CRLF setup | Low | Git rejected trailing whitespace on the added workflow declaration. Retry reported that the setup branch already existed. Git normalization and whitespace settings affect this result. |
| 8. Stale inbox note | Low | The plan has an Outcome and its local remote-tracking tip `578ab87` is an ancestor of the reviewed commit. The note still says running. Thomas decides whether to mark it kept. |

## 2. Can ignored files hide a bad commit?

Yes. A check can generate a missing module, load it successfully and leave
only ignored files. The current rule caught this in my reproduction.
Ordinary Git status showed no changes. Git cannot tell a legitimate install
from a generated substitute for a missing dependency.

I support dropping `--ignored` after trusted checks if the design states
that the project checks must establish reproducibility. Keep the strict
pre-check and reject tracked changes, ordinary untracked files and busy
worktrees. Update the output guidance in
[integration.md](../../.claude/skills/tm-advisor/integration.md).

**Restrict cleanup to the current invocation.** In
[integration-candidate.mjs](../../.claude/tools/integration-candidate.mjs),
line 160 calls `complete()` for an already published candidate. Line 190
calls it after a new push. Both reach cleanup at line 139. Lines 100–101
are the last protection for ignored files before Git removes a worktree.

Only relax cleanup for the candidate created, checked and verified as
published in this invocation. Pass that permission explicitly from the
fresh success path. A recorded SHA alone cannot establish when ignored
files appeared. Keep strict cleanup on recovery, repeated verification,
earlier attempts, plan worktrees and milestone worktrees.

## 3. Can validation skip the design after integration?

Yes, once the recorded step is `integrated` and the integration result
agrees with the milestone. In [milestone.mjs](../../.claude/tools/milestone.mjs)
lines 79–96, skip only the original checkout and design-byte checks.
Keep origin, workflow, branch and state identity validation. On a repeated
integration, retain the remote ancestry check at
`integration-candidate.mjs:156–163`.

An interrupted push can leave the step at `complete` without a verified
result. Keep design validation strict then. Treat missing, unreadable or
inconsistent state as open. Update [autonomous.md](../../.claude/skills/tm-advisor/autonomous.md)
to run preflight first and request status for relevant open IDs. The
current guide starts by enumerating every directory.

## 4. Can failed approval cleanup race with another approval?

A plain `rmdir` is safe if only the invocation that successfully created
the directory at `milestone.mjs:152` can attempt removal. Put that
exclusive creation outside the cleanup handler. A caller that loses
`mkdir` must never remove the winner's still-empty directory.

Wait for `lock()` to release `operation.lock`. If no worktree or state
exists, attempt one non-recursive removal. Preserve the approval error
if removal fails. A concurrent status operation can temporarily hold a
lock and prevent removal. Report the retained directory in that case.

## 5. Missed defect: the primary checkout can supply dependencies

**High severity for Node projects.** `milestone.mjs:56` puts state under
the common Git directory. `integration-candidate.mjs:31` places candidates
inside that state directory. In an ordinary clone the layout is as follows.

```text
repo/
├── node_modules/only-in-primary/index.js
└── .git/orchestrai/milestones/probe/candidate-<uuid>/
```

I created the module only in the primary checkout. The candidate check
printed `require.resolve('only-in-primary')` and loaded the module.
Node searched ancestor directories and resolved the primary checkout's
copy. Integration succeeded. The same check in a fresh clone of the
resulting dev commit failed with `Cannot find module 'only-in-primary'`.

This happens with the current strict ignored-file check. A fresh checkout
does not guarantee independent dependency resolution. Decide explicitly
whether to move candidates outside the primary checkout while preserving
ownership and cleanup checks, or defer isolation and document the limit.
If isolation enters scope, re-estimate plan 1 before approval.

## Required changes and regression coverage

- Limit relaxed cleanup to fresh success. Verify ignored files survive
  earlier attempts, interrupted push recovery and repeated verification.
  Verify tracked changes still block integration alongside ignored output.
- Record the dependency isolation decision and trusted-check assumptions.
  If isolation enters scope, use the primary-only module as a regression test.
- Test terminal status and re-verification without the design checkout.
  Reject changed origin and lost remote ancestry. Keep incomplete or
  unreadable records open and update the blank-start instructions.
- Test that a losing approval cannot remove the winner's directory.
  Preserve the retry test for a branch conflict.
- Use a repository without an origin for the integration-branch symlink
  test. That tool ignores extra arguments. Compare diagnostics and exit
  codes through both paths.
- Verify calculated costs for both new models, including Opus fast mode.
  The proposed IDs and rates match Anthropic's [model overview](https://platform.claude.com/docs/en/about-claude/models/overview)
  and [pricing](https://platform.claude.com/docs/en/about-claude/pricing).

## Not checked

- Hosted remotes, branch protection, CI or live Claude Code and Codex installs.
- Native Windows behavior. The CRLF reproduction ran on macOS.
- The original review transcript or Thomas's decision on keeping the inbox plan.
- A concurrent approval stress test. The race assessment follows the code.
- A patched implementation or a full suite after fixes.
