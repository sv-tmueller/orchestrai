# Review verdict and proposed milestone

27 December 2026 · Reviewed `dev` at `68a3ea3` · Proposed milestone `review-quality`

**Keep one independent review per plan.** Have the reviewer derive a
failure case from the requirement before reading the diff. Try the
session model for risky changes and a known lower tier for routine,
testable work. First fix the tools that can report success without
running the intended checks.

This is a recommendation for Thomas. The [current rules](../../AGENTS.md)
remain in force. The implementation needs its own design approval.

## Where the reviewers differ

Read the original positions and the later replies separately. [Opus](review-opus5-6.md)
and [Fable](review-fable5-2.md) each include another author's cross-check.
[Astra](review-astra6-3.md) reviews the workflow. Its [design review](review-astra6-3-design.md)
covers a separate set of tool defects. The authors used much of the same
evidence, so agreement alone carries little weight.

All three initially favor Claude building and Codex reviewing. None
shows that switching hosts catches more defects than a fresh reviewer
on the same host. The extra handoff needs a measurable benefit. Keep
it optional while testing that claim.

| Question | Opus 5.6 | Fable 5.2 | Astra 6.3 | Recommendation |
| --- | --- | --- | --- | --- |
| Change vendors? | Try Codex review, then swap roles. Later favors a paired test. | Try a swap for quota. Later withdraws it. | Compare fresh reviewers on the same diff. | Keep the current host by default. Test reviewer choice separately from developer choice. |
| When to review? | Once per plan. | Once per milestone with checks per plan. Later favors per plan. | Once per milestone, with early checks on risky dependencies. | Keep the plan pass. Challenge a shared decision before another plan relies on it. |
| Who fixes? | Reviewer for ordinary defects. Report sensitive changes, including permission text. | Reviewer, initially about 20 lines. Later judges what the fix authorizes. | Developer fixes one batch. Reviewer verifies the patch. | Let reviewers fix ordinary defects. Use a single developer batch for sensitive fixes within approved scope. |
| What to cut? | Routine design review. Start by deleting unused guard code and the mark. | Routine design review. Choose whether to wire or delete the guard. Separates the mark. | Automatic backlog work. Check dangerous assumptions early. | Keep short deferrals and the project builder check. Skip extra routine reviews. Resolve the guard trial separately. |
| What proves success? | Owner trial and a real feature. | Check, preview and confirmed Apply on a disposable repo. | Verify actual protection and CI on the final candidate. | Use all three where relevant. A fixture cannot show whether a real account can complete the flow. |

### Evidence behind the verdict

- **Review frequency.** The five-plan review missed the dependency leak.
  Single-plan reviews also missed symlink failures. There is no controlled
  comparison. The line counts reconcile. `git diff --shortstat` from
  `a65ea48` shows 2,896 additions through `14aea27` and 2,925 through
  the review fix `7851cf1`. More importantly,
  [plan-finish](../../.claude/tools/milestone.mjs#L243-L263) requires a pass
  on the exact tip including Outcome. [Integration](../../.claude/tools/integration-candidate.mjs#L65-L73)
  checks every plan. A green suite alone cannot supply that verdict.
- **What counts as a fix.** Keep the existing limit to a broken Done means
  item, a crash or data loss. A reproducible bug outside that limit goes
  to [later](../later.md) in one line. The reviewer should flag a proposed
  permission change even if it is one sentence. The [guard text test](../../.claude/workflows/__tests__/repo-guard-skill-text.test.mjs)
  can still pass with a contradictory instruction. The [token](../../.claude/skills/tm-repo-guard/repo-guard.mjs#L740-L747)
  confirms a matching preview. Only the [skill](../../.claude/skills/tm-repo-guard/SKILL.md#L44-L47)
  asks for the owner's fresh yes.
- **Cost.** The [one measured run](../superpowers/plans/2026-12-18-guard-local-profile.md#L68-L91)
  used Astra 6.2 to build and 6.3 to review. The reviewer fixed two defects
  and used about 15% of input tokens, including cache hits. That share
  says little about cost. There was no same-tier developer comparison.
  The [original brief](../superpowers/specs/2026-12-18-local-flow-rework-brief.md#L104)
  left that comparison open.

## Fix first in the separate review-fixes milestone

Use the [revised draft at 8d3b965](https://github.com/sv-tmueller/orchestrai/blob/8d3b96575ffae4064f48b6bc1d09039b59926482/docs/superpowers/specs/2026-12-22-review-fixes-design.md)
for the [codebase findings](../reviews/2026-12-22-codebase-review.md).
The draft records Thomas's decision to move the worktrees. Check the
milestone record for approval of the full design before starting.

1. **Make command failures visible.** On unmodified `68a3ea3`, macOS
   passed 3,067 of 3,068 tests. The installed workflow parsed empty
   output. A bad release-preview command exited 1 directly and 0 through
   a symlink. With `TMPDIR` resolved to its real path, all 3,068 tests
   passed. Resolve the entry path and compare output and exit status
   for all seven tools. Refresh missing prices separately from correctness
   checks. Treat unpriced usage as unknown.
2. **Move before relaxing cleanup.** [Fable](crosscheck-review-fixes-fable5-2.md)
   would document the risk and defer the move. Opus's wrong-version and
   skipped-test trials make that unsafe. In a scratch layout here, Node
   resolved a primary-only package from a candidate under `.git/` and
   failed to resolve it from a sibling. Move new milestone, plan and
   candidate worktrees beside the checkout. Preserve existing sessions.
   Install from the lockfile where applicable. Prove a deliberately failing
   test actually runs and blocks integration.
3. **Allow normal build output safely.** Start clean. Reject tracked or
   ordinary untracked changes after checks. Only the run that created,
   tested, pushed and verified the fresh candidate may remove its ignored
   output. Test that an interrupted push and retry preserve later files.
4. **Make retries safe.** Only a verified finished record may outlive its
   design checkout. Recheck origin and remote ancestry. Only the call that
   created an empty approval directory may remove it after failure.
   Exercise competing approvals and a retry.

## Proposed milestone · review-quality

Catch a wrong assumption before it reaches `dev`. Measure whether a
lower-tier developer saves time or money once fixes are included.

### 1. Choose the developer by risk (1–2 hours)

Replace the automatic downgrade in [AGENTS.md](../../AGENTS.md#L29-L33)
with this trial rule. Keep it in the project rules that Claude Code and
Codex share. The [plugin handoff](../../.claude/skills/tm-advisor/session.md#L44-L51)
already separates developer and reviewer.

> Use the session model for the builder check and fresh reviewer. Use it
> for development if the plan changes permissions, confirmation, external
> writes, data recovery or a contract another plan depends on. Include
> instructions that change those behaviors. Otherwise use one tier lower
> only when the host offers a known mapping and the plan has a repeatable
> acceptance check. If uncertain, use the session model. Never go above it.
> Keep medium effort and one developer for the whole plan.

On both hosts, expect a lower tier for a routine fixture change with
a known mapping. Expect the session model for a one-line approval
exception, recovery after interrupted cleanup, or a missing lower tier.
Record the actual model if known. Never infer a tier from a version number.
A useful handoff would read “The developer will use the session model
because this plan can delete files during recovery.”

### 2. Review from the requirement first (2–3 hours)

Give a fresh reviewer Thomas's decisions and Done means first. Have them
write a failure case before reading the plan, diff, tests and a factual
list of deviations. For example, put the wrong dependency version in the
primary checkout and see which one the candidate loads. Run the case.
Record the trigger, consequence, location and evidence.

For an ordinary in-scope defect, the reviewer shows the test failing,
then commits the fix with the passing test. The lead checks the test
premise. If a fix changes permissions, authentication, confirmation,
external writes or data safety, the reviewer reports it and withholds
the pass. Resume the developer once for corrections within scope.
The reviewer checks the patch and regression evidence without reopening
the whole review. Run the full suite and bind the pass to the final tip
including Outcome. Keep the review within `Review base..HEAD`.

Stop for wrong direction, wider scope, an unresolved blocker or two
failed attempts at the same check. Thomas decides.

### 3. Try the workflow on real work (1–3 hours of evaluation)

Use a real feature outside OrchestrAI. Record the trial in `docs/feedback.md`
and any unverified steps in the Outcome. For a routine plan with a known
lower tier, compare both tiers in disposable copies. Use the same frozen
plan, base, fixtures, effort, time budget and reviewer model in fresh
sessions. Keep replay changes off the integration branch. Count confirmed
misses, owner-found defects, rework minutes, elapsed time, quota waits
and usage by role. If a tier is unavailable, record the missing comparison.

For a separate vendor comparison, give fresh Claude and Codex reviewers
the same frozen risky diff, prompt and time limit before fixes. Have Thomas
judge anonymized findings. Repeat once per milestone for three milestones
if available. Keep a vendor handoff only if unique confirmed blockers
justify the added delay. With no paired evidence, leave it optional.

### Done means

- [ ] Both hosts give the expected developer choice and reason in all four
  cases. No dispatch exceeds the session model.
- [ ] A trial catches a seeded failure from the requirement. An ordinary
  fix has regression evidence. A reviewer leaves the approval exception
  untouched and withholds a pass until corrected.
- [ ] A real run records what Thomas tried and what escaped review.
  Compare total work through verification. Retain the lower tier for a
  tested class only if it saves time or cost without extra confirmed
  misses. Record insufficient evidence explicitly.
- [ ] Every plan has an independent pass on its final SHA. The full suite
  passes on the exact merge candidate published to `dev`.

### Not now

No mandatory vendor switch, new adapter, blanket second review, change to
release authority or guard rewrite. No automatic release to `main`.

## Separate guard decision

**Keep Check, Apply and the machine mark.** No production caller on
`68a3ea3` opens a command guard session. The [pending isolation trial](https://github.com/sv-tmueller/orchestrai/blob/f52edad8defd4550c333ce73206a18a796a655e6/.claude/guard/launch.mjs#L4-L9)
does. Decide its fate with Thomas before deleting the decision layer.
If retired, preserve the inbox URL parser and mark storage. If retained,
test ordinary work without enrollment, refusal on failed verification
for an enrolled write, and matching pushes that would include `main`
before enabling anything. Try any Apply change on a disposable personal
repo with fresh approval and a reread.

**Verify required CI separately.** Preserving an empty required list is
[deliberate](../superpowers/specs/2026-12-18-guard-local-profile-design.md#L73-L78).
Hold release if existing CI has no verified required gate. Leave changes
to Thomas. GitHub reported on 27 December that this repo requires
`Unit tests` on `main`, including for admins, and that `dev` is unprotected.
[CI](../../.github/workflows/ci.yml) runs on PRs and pushes to `main`.
For release, [preview the entire pending range](../../.claude/skills/tm-advisor/completion.md#L58-L109),
get Thomas's approval of both tips before opening the PR, verify required
checks and recheck the tips before merging. Changed tips need fresh approval.
Verify both parents of the merge commit.
