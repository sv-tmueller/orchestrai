# Guard readers implementation plan

**Goal** Make Check and repository classification agree on local setup.
Keep trusted enrollment independent of the machine mark.

Review base: 701c9e280ca5f4e2523e1b5742619e6e31c9a956

**Spec** [Retirement design, stage 3](../specs/2026-12-19-retire-legacy-design.md).
Read AGENTS.md and the Guard simplification Outcome before execution.

**Execution** After Thomas confirms, one general-purpose developer runs all
three tasks on `plan/guard-readers` with superpowers:executing-plans, Native.
No parallel groups. Use Node's built-in test runner, saved responses and
temporary state directories. All test filenames below are relative to
`.claude/workflows/__tests__/`.

**Architecture** Keep `evaluate(facts)` independent of marks. Share a small
wrapper between Check and lookup. Trusted sessions verify identity and
protection directly. Remove the old planner once both readers use local rules.

## Done means

- [ ] For an owned, active personal repo, only compliant protection plus a
  mark yields local setup. Check shows both facts. A mark alone never suffices.
- [ ] Trusted local enrollment survives missing or misleading machine state.
  Any trusted full entry stops the session with migration guidance.
- [ ] Old labels and merge options cannot select a different policy. Real CI
  and provider bindings survive. Confirmed mark-only Apply still works.
  The guard, inbox and full suite pass.

## Not now

No live GitHub calls in tests, policy edits on disk, consumer migration,
credential changes, enforcement hook, dispatch removal or release work.

## Review focus

Check for lost CI bindings on a protection update and accidental loss of
trusted enrollment when an obsolete entry appears beside a valid one.

## Per-task checks

Run each focused command after adding tests. Verify the expected failure.
Run it again after implementation and require a pass. Before each commit
run `git diff --check` and `npm test`. Stage only the named changes, check
`git diff --cached --check`, commit with the suggested subject and explain
why in the body. Push each task with `git push origin plan/guard-readers`.
Record the commit and results in the ledger. Stop after two failed fixes
for the same check.

### Task 1. Refuse obsolete trusted enrollment

- [ ] In `guard-policy.test.mjs`, replace full-profile success cases with
  rejection tests for full alone and mixed policies in either order. Include
  an unrelated full entry. Assert zero runner calls and actionable guidance.

  ```js
  const old = { id: 43, name: 'octo/other', profile: 'full' }
  for (const repos of [[old], [entry, old], [old, entry]]) {
    assert.throws(() => policy.parsePolicy(JSON.stringify({ repos })),
      /full.*obsolete.*identity.*local/i)
  }
  ```

- [ ] Exercise the valid local session with forged caller facts and cached
  state. Assert the same enforced decision before and after both compareMark
  calls. Check an unenrolled target with a mark stays unenrolled. Keep tests
  for incomplete protection, PR, tree and label evidence on valid local input
  so a parse error cannot satisfy them.
- [ ] Run `node --test .claude/workflows/__tests__/guard-*.test.mjs`.
  Expect the old parser to accept full and the missing-mark message to
  describe a full profile.
- [ ] In `.claude/guard/policy.mjs`, have `parsePolicy(text)` reject full
  before any remote read. Tell the owner to verify repository identity
  (name, owner and ID) and explicitly select local in the trusted policy.
  Keep strict JSON, field and duplicate validation. Remove the full merge
  settings branch in `openGuardSession`. Keep verified local reads, all
  target, owner, archive and organization checks and the command safeguards.
  `compareMark(false)` reports a missing machine mark for enrolled repos.
  Return null otherwise. Never change the decision or write policy.
- [ ] Repeat checks and commit `fix: reject obsolete full guard policies`.

### Task 2. Share the local setup decision

- [ ] In `guard-repo-class.test.mjs` and `repo-guard-local.test.mjs`, give
  Check and lookup the same mark and repo responses. Remove the temporary
  auto-merge exception. Assert expected results as well as parity. Compare
  per-repo reads. Use complete marked fixtures for protection failures.

  | Protection | Mark | Check | Fresh personal lookup |
  | --- | --- | --- | --- |
  | Compliant, old labels, auto and squash off | present | set up | personal-set-up |
  | Same | missing | not set up | personal-not-set-up |
  | Absent or still requires orchestrai/review | either | not set up | personal-not-set-up |
  | Unavailable | either | blocked | personal-not-set-up |
  | Malformed or unreadable | either | blocked or read error | personal-not-set-up |

- [ ] Cover malformed mark state, canonical names after rename, organization
  exclusion and a cached positive from the old reader. Preserve same-session
  reuse for new results and verify fresh sessions observe a changed mark.
  Run `node --test .claude/workflows/__tests__/{guard-repo-class*,repo-guard*}.test.mjs`.
  Expect the unmarked compliant case to expose the old fallback with legacy
  merge settings enabled and no pipeline labels. Include that fixture too.
- [ ] In `.claude/skills/tm-repo-guard/repo-guard.mjs`, extract the existing
  Check decision from `collect` and use it in both readers.

  ```js
  export function localReadiness(facts, marked) {
    const result = evaluate(facts)
    return !marked && result.state === 'set up'
      ? { ...result, state: 'not set up' } : result
  }
  ```

- [ ] In `.claude/guard/repo-class.mjs`, request local facts even without a
  mark. Match the canonical lowercase full name against the machine set from
  `.claude/guard/repo-state.mjs`. Unreadable state cannot grant setup.
  Preserve remote, ownership and organization handling. Require a current
  reader version for cached personal positives. Keep the existing fallback
  on failed reads. Only the wrapper's set up result grants personal-set-up.
- [ ] Repeat checks and commit `fix: align repository classification with guard check`.

### Task 3. Remove the remaining full planner

- [ ] In `repo-guard.test.mjs` exercise `planChanges` and `evaluate` without
  a profile. Supply complete compliant protection with a real required gate,
  old labels, disabled merge options and no observed jobs. Expect only the
  existing gate and no changes. Add orchestrai/review to the rule and expect
  only its removal. Retain tests for missing rules and observed CI.
- [ ] Run `node --test .claude/workflows/__tests__/{guard-*,repo-guard*}.test.mjs`.
  Expect the old default planner to request obsolete changes.
- [ ] In `.claude/skills/tm-repo-guard/repo-guard.mjs`, make local planning
  unconditional. Remove full-only label inference, merge toggles, CI install
  requirements and dead output. Keep supporting reads used for verification
  and reporting. Simplify `gatherFacts(call, info, requested, { verified,
  apply } = {})` and update callers in this module and both guard readers.
  Remove obsolete profile switches from protection parsing. Keep strict
  validation for incomplete rules, blank check names and invalid providers.
  Explicit null status checks are valid. Missing status evidence cannot
  prove setup. Update affected fixtures with explicit fields.
- [ ] Recheck mark-only preview, owner and token confirmation, stale refusal,
  no remote write for a mark alone, CI provider preservation and reread.
  Retain negative command tests. Remove tests only for retired behavior.
- [ ] In `orientation-files-text.test.mjs` expect Guard (kept) and Guard
  readers (running). Run `node --test .claude/workflows/__tests__/orientation-files-text.test.mjs`
  and see the old status fail. Update `docs/milestone.md` and link this plan.
- [ ] Repeat both focused checks and the full checks. Commit
  `refactor: retire the full guard planner`. Stop after the ledger entry.

## Finish

One reviewer checks Review base..HEAD against Done means. Follow AGENTS.md
for fixes. The lead records rulings, deferred minors, test results and
unverified live behavior in an Outcome commit before ledger cleanup.
Push and keep the plan branch for Thomas to try. No PR or integration.

## Outcome

Check and fresh repository lookup now require compliant protection and a
machine mark for local setup. Old cached personal setup results are checked
again. A trusted local session still verifies identity and protection
independently. Any full entry stops policy loading before remote reads
and explains how to migrate. No policy is rewritten.

All three tasks passed their focused and full checks. The final review
covered 701c9e2..3144dba and found no issues. It verified mixed policies
in either order and preservation of multiple providers for one check,
an unrestricted provider and a context-only check during verdict removal.
The full suite passed 3,553 tests after retiring obsolete planner cases.
No scope rulings or deferred minors.

Verification used fixtures and temporary state. Live GitHub behavior
remains unverified. Thomas decides whether to keep this branch on next.
