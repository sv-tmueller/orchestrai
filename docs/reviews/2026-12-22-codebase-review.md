# Codebase review - 2026-12-22

Reviewer: Claude Opus 5.6, one session, no second reader yet.
Reviewed: `dev` at `444ef4c`. Its content is identical to `main` at `006ed9b`.
Proposed fixes: [review fixes design](../superpowers/specs/2026-12-22-review-fixes-design.md).

The rebuild is in good shape. Two defects should be fixed before the
autonomous flow is used on other repositories (findings 1 and 2).

## Test result

`npm test` on macOS, Node 22.23.2: 3,067 of 3,068 pass. One test fails on
every run: "installed layout can resume a plan, integrate it, report, and
reject a stale release" in `workflow-entry.test.mjs`. Finding 1 is the
cause. The macOS temp directory is behind a symlink (`/var` to
`/private/var`). With a symlink-free `TMPDIR` the test passes. CI runs on
Linux and is green.

## Findings

"Reproduced" means the behavior was seen in a throwaway repository.

### 1. Tools exit 0 and do nothing when run through a symlink (reproduced)

Severity: high. A caller can read a skipped integration as a success.

Each tool runs its command only if `import.meta.url` equals
`pathToFileURL(process.argv[1]).href`. Node resolves symlinks in the first
value and keeps them in the second. If any part of the path is a symlink,
the two differ, the command is skipped, and the process exits 0 with no
output.

- `.claude/tools/milestone.mjs:333`
- `.claude/tools/integration-candidate.mjs:207`
- `.claude/tools/release-preview.mjs:150`
- `.claude/tools/completion.mjs:166`
- `.claude/tools/advisor-preflight.mjs:106`
- `.claude/tools/integration-branch.mjs:148` (same check, not run)
- `.claude/skills/tm-inbox/inbox.mjs:223` (same check, not run)

`.claude/skills/tm-repo-guard/repo-guard.mjs:1109` already resolves the
path with `realpathSync`. `workflow-setup.mjs` and `workflow-mode.mjs`
have no such check and work.

Reproduce from the repository root:

```sh
d=$(mktemp -d) && ln -s "$PWD/.claude" "$d/linked"
node .claude/tools/release-preview.mjs bogus; echo "exit $?"
node "$d/linked/tools/release-preview.mjs" bogus; echo "exit $?"
```

The first prints the usage error and exits 1. The second prints nothing
and exits 0.

The installed plugin path on the reviewed machine is not a symlink, so
daily use there is not affected today.

### 2. Integration refuses a project whose checks write ignored files (reproduced)

Severity: high for any repository with dependencies. No effect here.

After the checks pass, `.claude/tools/integration-candidate.mjs:172` calls
`requireClean(worktree, '--ignored')`. The candidate is a fresh checkout,
so a project with dependencies has to install them there. The ignored
`node_modules` then fails the check with "worktree is dirty or busy", and a
retry fails the same way.

Reproduced with a milestone that adds `node_modules/` to `.gitignore` and a
check command that writes `node_modules/a/i.js`. The same milestone
integrates when the check writes nothing. No test covers this case.

### 3. A finished milestone stays listed and its status can fail (reproduced)

Severity: medium. A blank advisor start asks for the status of each
relevant recorded ID.

- State directories are never retired, so `advisor-preflight` lists
  integrated milestones in `sessions` for good.
- `validate()` checks the original design worktree even after integration
  (`.claude/tools/milestone.mjs:91` and `:94`). Once that worktree is
  removed, `status` fails with `git rev-parse failed: spawnSync git ENOENT`.

### 4. A failed approve blocks its milestone ID (reproduced)

Severity: medium. It has a manual way out, but no guide names it.

`approve` creates the state directory (`.claude/tools/milestone.mjs:152`)
before it adds the worktree. If `git worktree add` fails, for example
because `milestone/<id>` exists, the empty directory stays. The next
`approve` fails with `EEXIST`, even after the cause is fixed.

### 5. Opus 5.6 and Sonnet 5.6 have no prices (observed)

Severity: medium. `.claude/tools/token-prices.json` was retrieved on
2026-11-26 and lacks both models. `token-usage.mjs` reports the review
session as "unpriced", and completion reports use the same table.

### 6. The guard allows `git push origin :` (reproduced against `decide`)

Severity: low, because no hook calls the guard. The refspec `:` pushes
every branch that exists on both sides, `main` included. In
`.claude/guard/rules/merge-rule.mjs:299` it becomes an empty branch name,
which is not the default branch, so the push passes. `git push origin feat :`
passes too.

### 7. Setup upgrade fails on Windows line endings (reproduced)

Severity: low. `workflow-setup.mjs:174` runs `git diff --cached --check`,
which rejects the added line because it ends in a carriage return. The
branch and worktree stay, so a retry fails with "setup branch already
exists".

### 8. A stale milestone note (observed)

`docs/milestone.md` marks the inbox plan as running. Its plan has an
Outcome and its branch is merged. The preflight reports it correctly.

## Owner questions, not defects

- `.claude/guard/` has 2,144 lines and its `guard-*` tests have about 5,700.
  Outside tests, only the inbox and the repo guard script use parts of it.
  Connect it or cut it back.
- `plan/guard-isolation` is reviewed and unmerged. Its live trial is
  pending. Its Outcome records a fix for the same symlink defect as
  finding 1 in its own launcher.

## Not covered

- The content of `tm-security-audit` and `tm-grill-me`.
- Live behavior in Codex, and any run against a hosted remote.
- Historical documents beyond their banners and file references.
- The quality of each test. Tests were read only near the findings.
