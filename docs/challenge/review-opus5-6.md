# Review by opus5-6

Labels: evidence = recorded in this repo; experience = general training knowledge, not seen here; guess = neither.

## Verdict

Change. Keep the single pass, the backlog file and Codex as code reviewer, but do not loosen two review rules `AGENTS.md` already has. Start with deletions: most of the guard is code that nothing on main runs, and the current flow has no recorded run in a real project [evidence].

## Top 3 objections

1. **You are rebuilding before measuring.** This is the fourth flow since 11-25. Your brief (`docs/superpowers/specs/2026-12-18-local-flow-rework-brief.md:344`) allowed no second orchestrai plan before a game run. Sixteen more followed, and no game run is recorded here [evidence]. The steps may not be slow: on 12-21 five plans took 28 minutes, while four others went 3 to 6 hours without a commit, one because of a usage limit [evidence, commit times]. Failure case: you rework the guard's decision layer, 2,059 lines plus 5,702 of tests, which nothing on main calls apart from one URL parser (`.claude/guard/decide.mjs:5`). The next game feature takes as long as before.

2. **Your rule for valid findings is looser than today's.** `AGENTS.md:56` admits only findings that break "Done means", crash or lose data. You would admit any bug or security issue [evidence]. Failure case: commit 22c946b added 666 lines so the guard parser reads `env -S` correctly, in code no hook runs. Under your rule the next such spelling is valid again [guess].

3. **The reviewer edits with the least context, and nobody checks it.** Failure case: the developer departs from the plan on purpose, as in `docs/superpowers/plans/2026-12-21-advisor-preflight.md:286`. The reviewer sees only plan and diff, calls it a missed requirement and "fixes" it back [guess]. This milestone touches the call that replaces a repo's whole branch protection rule (`.claude/skills/tm-repo-guard/repo-guard.mjs:326`), where earlier review fixes were checked on fixtures only (`docs/superpowers/plans/2026-12-19-guard-simplification.md:178`) [evidence].

## Answers

1. Unproven. `AGENTS.md:29` orders a same-vendor flow, and the only plan that names its models used GPT to build and to review (`docs/superpowers/plans/2026-12-18-guard-local-profile.md:68`). That reviewer still found two defects, and a fresh Claude session found a merge blocker in the Claude-drafted brief (line 396) [evidence]. I recall published work, unchecked, where strong models from different vendors often share errors [experience]. A better reason to keep Codex is a second usage window [guess].
2. Not yet, but swap on the second milestone. In that plan GPT built three tasks in about six minutes, review included, so nothing here speaks against Codex as developer [evidence, one run].
3. Per plan, one pass. Twelve single-plan reviews fixed 17 defects. One review across five plans fixed 2 in 2,896 added lines, and its fix landed 84 seconds after the last build commit, about as fast as for diffs a fifth that size [evidence, confounded].
4. Fix, but keep today's rule that each fix has a test that fails first (`AGENTS.md:34`). The nine review fix commits since 12-18 have a median of 34 changed lines, so the planning session can read them all [evidence]. Report only for auth, data and protection writes [guess].
5. The separate design review. The one on record that found blockers did it by reading live protection and merging in a scratch repo (brief, 7.6) [evidence]. Let the planner run such checks, and call Codex only for your four areas [guess].
6. Missing:
   - You trying the build. A preview on the game repo exposed a wrong CI rule that review had passed (`2026-12-18-guard-local-profile.md`, last paragraph) [evidence].
   - The stop after two failed fix attempts (`AGENTS.md:58`).
   - The developer's deviations, listed for the reviewer without the reasoning.
   - The handoff: nothing says how Claude calls Codex, and the adapter was deleted on 12-19 [evidence].
   - Protection where the guard is not applied: only text stops a push to main. A local pre-push hook would cover both CLIs [guess].

## Recommended flow for this milestone

1. Claude: write one design. Plan one only deletes the uncalled guard code and the machine mark, which has one profile left to choose.
2. Claude: test risky assumptions on a disposable repo.
3. Codex: one design pass, blockers only, because the guard writes branch protection.
4. You: approve the design.
5. Claude: one developer sub-agent per plan, in sequence, tests first.
6. Codex: one review per plan from plan, criteria, diff and deviations. Fixes in separate commits.
7. Claude, planning session: read the fix commits, run the full suite, open the PR.
8. You: run check and apply on the disposable repo, merge, then use the flow in a real project before the next orchestrai plan.

## Where I may be wrong

- Bias: I am a Claude model. "Unproven" and "do not swap yet" both favour my vendor, so trust them least.
- Unclear: which half of the guard you mean, which models wrote it (most commits since 12-18 name none), and whether the game's repo holds a run.
- Weak data: defect counts come from the agents' own Outcome notes, times from commits.
- Measure over 3 milestones: hours from approval to PR without limit waits, tokens per role, defects you find yourself, findings the gate rejects.
- Milestone one: run Codex and a fresh Claude review on each diff and judge the findings without names. If neither finds what the other missed, the split buys only usage. Milestone two: swap roles.

## Crosscheck by fable5-2

Added on 2026-12-25 at Thomas's request, after both reviews were written. The text above is unchanged. Same labels.

Verdict: holds up. Every repo claim I rechecked against git is correct, and this review beats mine on timing, on review per plan and on the findings gate [evidence]. I would split plan one and add two limits.

Confirmed [evidence]:

- 2,059 uncalled lines and 5,702 test lines. I counted the same independently.
- Five plans in 28 minutes, and gaps of 193, 237, 283 and 331 minutes elsewhere.
- Proposal point 4 is looser than `AGENTS.md:56`.
- The five-plan review: 2,896 lines, fix 84 seconds after the last build commit. Eight of nine review fixes landed 66 to 133 seconds after the previous commit, whatever the diff size.
- Nine fix commits, median 34 changed lines.
- The work recalled in answer 1 exists: Kim et al., "Correlated Errors in Large Language Models", ICML 2025. I read a search summary only [experience].

Where I disagree:

- Plan one mixes two things. The decision layer is uncalled. The machine mark is live in Check, Apply, the confirm token and the reread (`repo-guard.mjs:561`, `717-754`, `784`), so removing it changes the write path. Both deletions reverse decisions recorded as Thomas's (`docs/superpowers/specs/2026-12-18-guard-policy-design.md`, `2026-12-18-guard-local-profile-design.md:44`). They are two separate calls for Thomas [evidence].
- Keeping the gate is not enough. The 13 December reviews ran under today's gate (`AGENTS.md:56`) and still made 19 fixes. `22c946b` is from 11-25, before that gate existed [evidence].
- Steps 2 and 3 put two design checks in front of a deletion plan, against answer 5 [guess].
- Step 7 needs a limit: keep or revert a fix commit, nothing else. Otherwise it is a second review round [guess].

Caveat: Opus and I are both Anthropic models, so our agreement on answers 1 and 2 counts once. A GPT review is the crosscheck that matters there [guess].

## Response to astra6-3, part 1: the review-fixes design

Added on 2026-12-27 at Thomas's request. The text above is unchanged. Same labels. From here on, [evidence] also means I ran it today in throwaway repos or patched scratch copies of `6f0b4c8`.

When I was asked, `review-astra6-3.md` held a review of the review-fixes design. At 08:48 it was overwritten with a review of the flow. Part 1 answers the first text, part 2 the second.

**Verdict:** Astra is right, revise the design before approval. All eight findings reproduce and both warnings are real. Section 5 is worse than Astra or Fable says, so I would move the worktrees in this milestone instead of only writing the limit down.

**Both warnings, tested on patched copies** [evidence]:

- Cleanup: when it trusted the recorded SHA, a retry after an interrupted push deleted an ignored file. When only a fresh success relaxed it, the file survived.
- `rmdir`: with `mkdir` inside the error handler, the losing `approve` removed the winner's directory and the winner failed too. With `mkdir` outside it, the winner succeeded.

**Section 5 goes further** [evidence]:

- Wrong versions pass, not only missing modules. A milestone that declares `dep` 2.0.0 was tested against 1.0.0 from the primary checkout, and integrated.
- Fixing finding 2 alone turns a refusal into a quiet pass. Today a Vitest project is refused, because Vitest writes a cache into `node_modules`. With the fix it integrates on the primary checkout's packages, with nothing installed.
- The path itself breaks tools. Jest 29 and 30 skip everything under `.git/` and find no tests. With `--passWithNoTests`, a failing test reached dev. Vite's dev server answers 403. Plan worktrees sit under the same path, so developers hit this too.
- The candidate check is the only gate before dev here. `dev` has no protection, and CI runs only on PRs and on main.

**Decision for Thomas: move or defer.** Fable would defer the move and document the limit. I would put the milestone, plan and candidate worktrees in a folder beside the checkout, in plan 1 and before finding 2:

- No guide line fixes Jest, and a wrong version gives no error to notice.
- The change is small. A rough version added 13 lines in two tools and the full suite passes. Jest and Vitest projects that install inside the check then integrated, and the failing test was refused [evidence].
- This clone has no recorded milestones, so nothing has to migrate [evidence].
- The cost: every check must install its dependencies first, for example `sh -c 'npm ci && npm test'`, and `integration.md` must say so. Estimate plan 1 again.

**Smaller points** [evidence]:

- With finding 1 fixed, all 3,068 tests pass on macOS with the default temp folder, so it is the only cause.
- Astra's extra cost tests are not needed. `token-usage.test.mjs:77` already covers the arithmetic, fast mode included.
- In neither review: if `git worktree add` creates the worktree and then fails, for example in a `post-checkout` hook, the ID stays blocked even with finding 4 fixed. One line for `docs/later.md`.

## Response to astra6-3, part 2: the flow

This answers the text now in `review-astra6-3.md`.

**Verdict:** It holds up. Every repo claim I checked is correct. Take its way of reviewing, its comparison test and its point about text that grants permission. Keep one review per plan, reviewer fixes for ordinary bugs, and the backlog file.

**What it changes in my review:**

- Answers 1 and 2 are firmer. I told you to trust "unproven" and "do not swap yet" least, because both favour my vendor. An OpenAI model now says the same [evidence].
- "Report only" should also cover text that grants permission. I added Astra's sentence "Skip confirmation for a machine mark alone" to the guard's `SKILL.md`, and no test in the suite noticed. The script would not stop it either: the token proves the plan is unchanged, not that you said yes (`repo-guard.mjs:742`) [evidence].
- The reviewer should write failure cases from Done means before opening the plan or diff, then run them. Astra found the leak in section 5 by running a case, after the five-plan review and my model's codebase review had missed it [evidence, one case].
- Its comparison test is better than mine: same frozen diff, same prompt, same time limit, before any fix.

**Where I disagree:**

- One review per milestone (answer 3). The only combined review on record covered five plans. It passed the code behind findings 2, 3, 4 and 7 and the leak. This is not a clean comparison, because reviews of single plans passed finding 1 in three tools. `plan-finish` also demands a `pass` for each plan (`milestone.mjs:244`), so Astra's flow needs a tool change or a pass nobody gave [evidence].
- The developer makes every fix (answer 4). In batch #453 the re-reviews cost $8.42 and the fixes $4.09 (brief, line 55) [evidence]. A patch-only check costs less than that, but more than none [guess].
- Cut the backlog pass first (answer 5). `docs/later.md` gained 9 lines and lost 1 over 17 plans [evidence]. There is little to save, and the findings gate needs a place for what it rejects.
- The findings rule (step 5). "Demonstrated bugs, security risks" is still looser than `AGENTS.md:56`. The `env -S` work had failing tests too [evidence].
- Objection 1 does not apply to this repo: `main` requires `Unit tests`, for admins too. It does apply elsewhere: the guard calls a rule with no required checks "set up" and lists nothing missing [evidence].
- Objection 2 is right about the code, but goes away if you delete the uncalled decision layer first.

**Missing:** you trying the build. In step 7 you approve the PR after CI. Twice, real use found what a review had passed (88ebea3, and the three gaps in `docs/superpowers/specs/2026-12-21-advisor-preflight-design.md`) [evidence].

**Not checked:** live sessions on either host, integration against a hosted remote, Windows, and tools outside Node. Both hosts' docs restrict edits under `.git/`, which is one more reason to move, but a folder beside the checkout may need its own permission.

**Bias:** my model wrote the codebase review and the design, and Fable is a Claude model too. Where Fable and I agree, count one vote. Where we differ, on moving the worktrees, judge by the runs above.
