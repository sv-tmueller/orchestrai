# Advisor preflight implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A blank advisor start checks plugin trust before any tool runs, reports zero sessions for a missing directory and lists legacy items.

**Architecture:** The trust check is Git-only prose in advisor step 2. One read-only tool, `advisor-preflight.mjs`, reports sessions and the legacy sweep as JSON. `autonomous.md` runs it on a blank start.

**Tech stack:** Node built-ins and Git only. Tests with `node --test`.

**Spec:** [Advisor preflight](../specs/2026-12-21-advisor-preflight-design.md)

Review base: ab7157f93a44539b251f1fbe14184df173ab9db6

**Execution:** One general-purpose developer, superpowers:executing-plans,
Native. No parallel groups. Budget 2 to 3 human hours.

## Global constraints

- Run each task's test file red first and check the failure, then green.
- Tests use `makeRepo`, `git`, `cli` and `run` from
  `.claude/workflows/__tests__/fixtures/autonomous/repo.mjs`. Local bare
  remotes and disposable checkouts only.
- The tool writes nothing: no ref, file, fetch or state.
- `tm-advisor/SKILL.md` must not grow: `split('\n').length` stays at most 125
  (124 lines). Only step 2 of that file may change. If the text does not
  fit, stop and report `NEEDS_CONTEXT` with the line arithmetic.
- Run `git diff --check` and `npm test` before each commit. Stage only
  named files. Conventional commit, lowercase subject, reason in the body.
- After each task push `plan/advisor-preflight/advisor-preflight` to origin,
  then record the ledger line.
- Stop after two failed fixes for the same check. Anything noticed that
  Done means does not need goes to `docs/later.md` as one line.
- Stop after the last task's ledger line and report. No final review, no
  ledger cleanup, no finishing skill.

## Review focus

- A Git failure in the tool must exit non-zero with a message, never print
  a partial or empty report that reads as "nothing open".

## File map

- Create `.claude/tools/advisor-preflight.mjs`: the read-only report.
- Create `.claude/workflows/__tests__/advisor-preflight.test.mjs`.
- Modify `.claude/skills/tm-advisor/SKILL.md`: step 2 only.
- Modify `.claude/skills/tm-advisor/autonomous.md`: "Start or resume".
- Modify `.claude/workflows/__tests__/workflow-entry.test.mjs`: text tests.

---

### Task 1: Commit the design and manifest, report sessions

**Files:**
- Commit as they are: `docs/superpowers/specs/2026-12-21-advisor-preflight-design.md`, `docs/milestones/advisor-preflight.md`, this plan
- Create: `.claude/tools/advisor-preflight.mjs`
- Test: `.claude/workflows/__tests__/advisor-preflight.test.mjs`

**Interfaces:**
- Produces: `export function preflight(cwd, sha)` returning
  `{ sessions: string[], legacy: { staleRecords: [], reviewedUnmerged: [], unmergedBranches: [] } }`.
  CLI: `node advisor-preflight.mjs <integration-sha>` prints that JSON and
  exits 0. Any error prints the message to stderr and exits 1. A missing or
  non-40-hex argument is an error.
- Consumes: `git` and `commonDir` exported by `.claude/tools/milestone.mjs`.

- [ ] **Step 1: Commit the three docs unchanged**

`docs: add the advisor preflight design, manifest and plan`. Do not edit
the design or the manifest: their bytes are pinned.

- [ ] **Step 2: Write the failing tests**

```js
const preflight = (cwd, ...args) => cli(cwd, 'advisor-preflight.mjs', ...args)
const sha = cwd => git(cwd, 'rev-parse', 'origin/dev')

test('a missing milestones directory means zero sessions', t => {
  const { cwd } = makeRepo(t)
  const result = preflight(cwd, sha(cwd))
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).sessions, [])
})

test('recorded sessions are listed by directory name', t => {
  const { cwd } = makeRepo(t)
  cli(cwd, 'milestone.mjs', 'approve', 'first', 'design.md', 'build')
  assert.deepEqual(JSON.parse(preflight(cwd, sha(cwd)).stdout).sessions, ['first'])
})

test('an unreadable milestones path is an explicit error', t => {
  const { cwd } = makeRepo(t)
  mkdirSync(join(cwd, '.git', 'orchestrai'))
  writeFileSync(join(cwd, '.git', 'orchestrai', 'milestones'), 'not a directory')
  const result = preflight(cwd, sha(cwd))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /milestones/)
})

test('a missing integration commit argument is refused', t => {
  const { cwd } = makeRepo(t)
  assert.equal(preflight(cwd).status, 1)
})
```

- [ ] **Step 3: Run red**

Run: `node --test .claude/workflows/__tests__/advisor-preflight.test.mjs`
Expected: FAIL, module not found.

- [ ] **Step 4: Implement `preflight` with sessions only**

Read `join(commonDir(cwd), 'orchestrai', 'milestones')` with `readdirSync`.
Only `ENOENT` on that exact path gives `[]`. Every other error is rethrown
with the path in the message. Return directory names sorted. `legacy`
holds three empty arrays for now.

- [ ] **Step 5: Run green, then `npm test`, commit, push, ledger**

`feat: report milestone sessions in a read-only advisor preflight`

---

### Task 2: Legacy sweep

**Files:**
- Modify: `.claude/tools/advisor-preflight.mjs`
- Test: `.claude/workflows/__tests__/advisor-preflight.test.mjs`

**Interfaces:**
- Produces, inside `legacy`:
  - `staleRecords: [{ plan: string, branch: string | null }]`
  - `reviewedUnmerged: [{ branch: string, tip: string, plan: string }]`
  - `unmergedBranches: [{ branch: string, tip: string, ambiguousPlan: boolean }]`
  Each list is sorted by `branch` or `plan`.

Rules the tests pin:

- Live heads come from `git ls-remote --heads origin 'refs/heads/plan/*'`.
  A non-zero exit is the error `remote lookup failed`.
- A head whose commit is not in the local object store is the error
  `remote head <branch> is not fetched`. The tool never fetches.
- Skip every head named `plan/<id>/...` where `<id>` is in `sessions`.
- Merged means `git merge-base --is-ancestor <tip> <sha>` exits 0. Exit 1
  means unmerged. Any other exit is an error.
- Plan match for `plan/<slug>`: file names in
  `git ls-tree --name-only <tip> docs/superpowers/plans/` that match
  `^\d{4}-\d{2}-\d{2}-<slug>\.md$`. A slug containing `/` matches nothing.
  Exactly one match with a line `## Outcome` gives `reviewedUnmerged`. Two
  or more matches give `unmergedBranches` with `ambiguousPlan: true`.
  Otherwise `unmergedBranches` with `ambiguousPlan: false`.
- Stale records: read `docs/milestone.md` at `<sha>`. A missing file gives
  none. An entry is a line matching
  `^\d+\.\s+\[[^\]]*\(running\)\]\(([^)]+)\)`. Its plan path is the link
  resolved from `docs/`. It is stale when that plan file at `<sha>` has a
  line `## Outcome` and `plan/<slug>` is either absent from the live heads
  or merged. `<slug>` is the file name without date and `.md`. `branch` is
  the name when it exists on origin, else `null`.

- [ ] **Step 1: Write the failing tests**

One test per case, each building its state in a `makeRepo` fixture with a
small local helper `planBranch(cwd, slug, { outcome, files })` that creates
`plan/<slug>` from `dev`, commits the named plan files and pushes it:

| Test name | Setup | Expected |
|---|---|---|
| reviewed unmerged branch | `plan/alpha`, `2026-01-01-alpha.md` with `## Outcome` | `reviewedUnmerged` is `[{ branch: 'plan/alpha', tip, plan: 'docs/superpowers/plans/2026-01-01-alpha.md' }]` |
| unmerged branch without Outcome | `plan/beta`, plan file without Outcome | `unmergedBranches` is `[{ branch: 'plan/beta', tip, ambiguousPlan: false }]` |
| two matching plan files | `plan/gamma`, `2026-01-01-gamma.md` and `2026-01-02-gamma.md`, both with Outcome | `unmergedBranches` has it with `ambiguousPlan: true`, `reviewedUnmerged` is empty |
| merged branch is not listed | `plan/delta` merged into `dev` and pushed | all three lists empty |
| branch deleted on origin | `plan/eps` pushed, fetched, then `git push origin --delete plan/eps` without pruning | all three lists empty, `refs/remotes/origin/plan/eps` still exists |
| stale record | `dev` has `docs/milestone.md` with `2. [Zeta (running)](superpowers/plans/2026-01-01-zeta.md).` and that plan file with Outcome, no `plan/zeta` on origin | `staleRecords` is `[{ plan: 'docs/superpowers/plans/2026-01-01-zeta.md', branch: null }]` |
| running record without Outcome | same without Outcome | `staleRecords` empty |
| session plan branches are left out | approve, claim and `plan-start` a session `first`, push its plan branch | all three lists empty |
| failed remote lookup | `git remote set-url origin <missing path>` | exit 1, stderr matches `/remote lookup failed/` |

- [ ] **Step 2: Run red**

Run: `node --test .claude/workflows/__tests__/advisor-preflight.test.mjs`
Expected: the new tests FAIL on empty lists or exit code.

- [ ] **Step 3: Implement the sweep in `preflight`**

Use `spawnSync('git', ...)` directly where an exit code must be read. Use
`git cat-file -e <sha>:<path>` to tell a missing file from a failure.

- [ ] **Step 4: Run green, then `npm test`, commit, push, ledger**

`feat: list legacy plan branches and stale records in the preflight`

---

### Task 3: Trust check in the advisor and the handoff lines

**Files:**
- Modify: `.claude/skills/tm-advisor/SKILL.md` (step 2 only)
- Modify: `.claude/skills/tm-advisor/autonomous.md`
- Test: `.claude/workflows/__tests__/workflow-entry.test.mjs`

**Interfaces:**
- Consumes: the CLI from Task 1, called as
  `node "$plugin/tools/advisor-preflight.mjs" <sha>`.

- [ ] **Step 1: Write the failing text tests**

```js
test('advisor checks plugin trust with Git before any tool runs', () => {
  const advisor = guide(source, 'SKILL')
  const at = text => { const i = advisor.indexOf(text); assert.notEqual(i, -1, text); return i }
  const fetchStop = at('Stop if the fetch fails')
  const live = at('git ls-remote --heads origin main dev next')
  const firstTool = at('node "$plugin')
  assert.ok(fetchStop < live && live < firstTool)
  assert.match(advisor, /git rev-parse --show-toplevel/)
  assert.match(advisor, /hold[\s\S]*orchestrai:tm-advisor/)
  assert.match(advisor, /workflow-mode\.mjs[\s\S]*HEAD[\s\S]*no further tool/)
  assert.doesNotMatch(advisor, /absolute equivalent|fetch or resolver/)
  assert.ok(advisor.split('\n').length <= 125)
})

test('a blank start runs the preflight and names the three legacy groups', () => {
  const adopted = guide(source, 'autonomous')
  assert.match(adopted, /node "\$plugin\/tools\/advisor-preflight\.mjs" <sha>/)
  assert.match(adopted, /zero sessions/)
  assert.match(adopted, /reviewed, unmerged: confirm disposition/)
  assert.match(adopted, /[Ss]tale records?[\s\S]*note edits/)
  assert.match(adopted, /says nothing about activity/)
  assert.match(adopted, /never blocks/)
})
```

- [ ] **Step 2: Run red**

Run: `node --test .claude/workflows/__tests__/workflow-entry.test.mjs`
Expected: both new tests FAIL.

- [ ] **Step 3: Rewrite advisor step 2**

Order: fetch, "Stop if the fetch fails", resolve `$plugin`, trust check,
setup inspect, resolver, HEAD recheck. Content the text must carry:

- Compare the real path of `$plugin` with `git rev-parse --show-toplevel`.
  Outside the checkout: trusted as today.
- Inside the checkout: trusted only when `git rev-parse HEAD` equals a head
  printed by `git ls-remote --heads origin main dev next`. Tracking refs do
  not count. A failed lookup is a hold.
- On a hold run no `node` tool. Report the path, HEAD and that the
  installed `orchestrai:tm-advisor` can be used instead.
- After `workflow-mode.mjs`, a trusted checkout's HEAD must equal the
  returned main or integration commit, or the advisor holds and runs no
  further tool.
- Delete "or the trusted installed plugin's absolute equivalent" and the
  "fetch or" in "Stop if the fetch or resolver fails". Keep every other
  sentence of step 2. Touch no other step.

- [ ] **Step 4: Add the handoff lines to `autonomous.md` "Start or resume"**

On a blank request run the preflight with the pinned integration `<sha>`.
State that an empty `sessions` means zero sessions and nothing to resume,
and that a failed run stops. Show the three groups: stale records as note
edits and not work, `reviewedUnmerged` as "reviewed, unmerged: confirm
disposition", unmerged branches with the words "says nothing about
activity". State that the sweep never blocks and Thomas decides.

- [ ] **Step 5: Run green, then `npm test`, commit, push, ledger**

`feat: check plugin trust before tools and sweep legacy work on a blank start`

Then stop and report.

## Outcome

Built in four commits, reviewed at 2d3eef2 with verdict PASS and no fixes.

Rulings

- Thomas accepted the wider wrap of advisor step 2. `SKILL.md` stays at
  124 lines. No rule was reworded. The two named deletions alone did not
  pay for the new text.
- `light-flow-text.test.mjs` changed outside the file map. It asserted the
  two phrases the design deletes.
- The tool tells a missing file from a failure with `git ls-tree`, because
  `git cat-file -e` exits the same way for both.
- The tool also refuses an integration commit that is not in the clone.
- A plan file matches only as `<date>-<slug>.md`, stricter than the design.

Deferred, see docs/later.md

- Run from a subdirectory, the tool misfiles reviewed branches.
- The trust lookup also matches heads ending in `/main`, `/dev` or `/next`.
- Step 2 implies, but does not state, that an outside `$plugin` is trusted
  and that the second hold reports path and HEAD.
- Session plan branches are skipped by directory name.

Not verified

- No live advisor run of the new step 2 or the blank-start handoff.
- The "remote head is not fetched" error has no test.
- Behaviour against a hosted remote. Tests use local bare remotes.
