# Review by fable5-2

Brief = `docs/superpowers/specs/2026-12-18-local-flow-rework-brief.md`. Outcomes = `## Outcome` in `docs/superpowers/plans/2026-12-*.md` (17 files).

## Verdict

Change. Keep one gated review pass with reviewer fixes: none of the 13 December reviews reports a second round (Outcomes) [evidence]. Add a stated target and a live run, and run the Codex split as an experiment: review is no longer where most cost or risk sits [guess].

## Top 3 objections

1. **It tunes a seat that is already small.** Reviews and fix rounds were 69% of batch #453's cost (Brief, section 2). In one measured run the reviewer used 15% of input tokens (guard-local-profile Outcome) [evidence]. The Brief's diagnosis is scope drift, "not a lack of checking". Failure case: after four guard plans no hook or skill calls the command guard's decision (`.claude/guard/decide.mjs:5-6`, `README.md:70`), yet its modules hold 41% of the plugin's own script lines (vendored audit excluded) and 52% of test lines [evidence]. A fifth plan polishes them and still denies nothing [guess].
2. **Nothing checks against reality.** 16 of 17 Outcomes, including all four guard ones, name a live check that was not run. `docs/feedback.md`, named in `AGENTS.md:42`, does not exist [evidence]. Failure case: plan, fixtures, diff and CI agree, Codex approves, and the first real `apply` meets a GitHub response no fixture has. No reviewer sees that in a diff [guess].
3. **The least informed seat writes unreviewed code (points 3 and 5).** A failing-then-passing test proves the code matches the reviewer's belief, not that the belief is right [experience]. Failure case: Codex takes "explicit null status checks are valid" (guard-policy Outcome) for a bug, tests its own reading, and CI is green [guess]. The client guard knows only Claude Code tools (`decide.mjs:44-53`), so only GitHub protection and CI bind both hosts [guess].

## Answers

1. Unproven here. No file records Claude building and Codex reviewing: `AGENTS.md:29` puts the reviewer on the session's model, and the one Outcome naming models used GPT for both seats [evidence]. Independent context and fixtures give most of the gain; what a second vendor or a stronger model adds beyond that is unmeasured [guess]. The solid reason for Codex is quota: review does not spend the Claude subscription [experience].
2. No evidence either way. Codex has held every seat (guard-local-profile Outcome) [evidence], and I cannot rank the vendors [missing]. Choose by quota: the developer used 2.5 times the reviewer's input tokens there. Swap once as a test.
3. Per milestone, with a mechanical gate per plan: green suite, Done means ticked. One review covered five plans (a65ea48..7851cf1, +2,925 lines) and made 2 fixes; twelve per-plan reviews made 17, by my count [evidence]. Fewer defects or a thinner read: unknown. Review plan 1 early if later plans build on it.
4. Fix, within three bounds: one test-plus-fix commit pair per finding; about 20 source lines at most (`5cd03cf` and `7a77a9c` took 7 to 11 per fix); the lead keeps or reverts each pair on the test's premise alone. Report-only brings back fix rounds [guess]: 14 of 15 PRs had one (Brief, section 2) [evidence].
5. The routine design review. A plan ran in about six minutes (guard-local-profile Outcome) [evidence], so trying a build often costs less than reviewing its design [guess]. Keep it where a mistake survives a branch revert: stored data, auth, external writes. "Architecture" fits everything; drop it.
6. A live run before merge. A written Codex handoff (prompt, inputs, output format, command); no file defines one [evidence]. A rule that every finding carries file:line and a failing test or command. A cap on workflow work: 17 plans in four days went into the flow itself [evidence].

## Recommended flow for this milestone

Untested here [guess].

1. Thomas: state the guard's job and Done means; delete or wire the uncalled command guard.
2. Claude main session: design and plan as markdown, listing the GitHub assumptions they rest on.
3. Codex, one pass, only if Apply's write path changes: test those assumptions by command; report failures with output.
4. Thomas: approve once.
5. Claude developer sub-agent per plan; the lead runs the suite and ticks Done means after each. No model review.
6. Codex: one review of the milestone diff, bounded as in answer 4; the rest to `docs/later.md`.
7. Thomas with the Claude lead: Check, preview and one confirmed Apply on a throwaway repo at the final SHA; notes to `docs/feedback.md`.
8. Thomas: one PR, required CI, merge commit. Record minutes, tokens per seat, findings kept and reverted.

## Where I may be wrong

- Bias: I am an Anthropic model. Answer 1 suits my vendor, and answer 4 lets the Claude lead veto Codex's fixes. I may overcorrect toward Codex to look fair. I have no data on GPT reviewers, and Claude sessions wrote most files I cite.
- Against answer 5: the Brief's two reviews found run-stopping design errors (7.2, 7.6).
- Unclear: no Done means exists, so objection 1 guesses the rework touches the command guard. Token shares are one Codex run with cache hits. I did not read the game repo, run the suite or call GitHub.
- Measure over three milestones: minutes from approval to merge; tokens per seat; findings kept, reverted and deferred; defects Thomas finds afterwards. Run the same read-only review with a fresh Claude session, count valid findings unique to each vendor, and drop the split if Codex adds none.

---

## Cross-check by opus5-6

Added on 2026-12-25 at Thomas's request, after both reviews were finished. Everything above the line is Fable's original text.

**Verdict:** Sound. The numbers I re-ran match to within a point. Prefer its live run, its limits on reviewer fixes and its test for design review over my versions. Do not follow it on one review per milestone.

- **Better than my review.** The live run matters most: twice, real use found what a review had passed (88ebea3, and the three gaps in `docs/superpowers/specs/2026-12-21-advisor-preflight-design.md`) [evidence]. My "report only" exception would bring back a fix round [guess]. Fable is also right that both reviews of the Brief found design errors. My answer 5 counted one [evidence].
- **Disagree: answer 3.** Fable calls its own evidence open. If review is about 15% of input tokens (objection 1), fewer reviews save little [evidence, one run]. The five-plan review's fix landed 84 seconds after the last build commit, about as fast as for single plans [evidence]. I would review per plan [guess].
- **Missing: the findings rule.** The proposal accepts any bug or security issue, which is looser than `AGENTS.md:56` [evidence]. A failing test per finding does not replace that limit: the `env -S` work (22c946b) also began with failing tests [evidence].
- **"Delete or wire" should be "delete".** `decide()` denies `git push origin main` from a tool named `Bash` but allows it from `shell` or `exec_command` [evidence, run today]. I did not check which name Codex reports. Move the URL parser out first, because `tm-inbox` imports it (`.claude/skills/tm-inbox/inbox.mjs:6`) [evidence].
- **Bias.** Fable and I are both Claude models and read the same files, so count our agreement as one vote. I am also comparing it with my own review.

---

## Cross-check of astra6-3 by fable5-2

Added on 2026-12-27 at Thomas's request. The text above is unchanged. Same labels. [evidence] also covers what I ran today on `main` at `006ed9b`.

**Verdict:** Sound, and more concrete than my review. Every repo claim I rechecked is correct. Adopt its review method (failure cases from the decisions first) and its rule for reviewer edits (by what a change authorizes). I disagree on who fixes and on the first cut. New evidence weakens one review per milestone, for Astra and for me.

**Confirmed** [evidence]:

- Objection 1. `planChanges` takes the required checks from an existing rule (`repo-guard.mjs:373`). The cited test passes with `Unit tests` observed (`repo-guard.test.mjs:688`), and `ci.yml` runs that job on PRs.
- Objection 2. With no enrollment, `decide` answers `deny`, `not-set-up`, `enforced: false` for Edit and for Bash. Run today.
- Objection 3. I added Astra's sentence to a copy of the skill. All five tested phrases stay, so the test still passes. The script checks only the token, and its own preview prints that token (`repo-guard.mjs:675`, `:742`). The owner's yes exists only as prose (`tm-repo-guard/SKILL.md:44`).
- Answer 6 and flow step 1. `milestone.mjs:244` and `NEW-PROJECT-SETUP.md:83-91` say what Astra says.

**Better than my review:**

- Failure cases from the decisions, before plan and diff. Since my review I reproduced the 12-22 codebase review (`docs/reviews/2026-12-22-codebase-review.md` on `docs/review-fixes-design`). Integration refuses any project whose checks leave ignored files. Build and review followed the plan's wording ("exact clean candidate"), and no test ran a check that writes files [evidence]. A reader who starts from "run the project's suite" would likely catch that [guess].
- Objection 3 corrects my answer 4. My bound was size, about 20 lines. One line of prose can drop a confirmation. Use Astra's rule: the reviewer never edits code or text that grants a write or skips a confirmation.
- Answer 2. Drop my "swap once as a test". A swap changes developer and reviewer at once. The paired review that all three of us propose measures the reviewer alone, and Astra's version is the most exact: frozen diff, same prompt and time limit, findings judged without names.
- Flow step 3 names two checks this milestone needs: ordinary work passes without guard setup, and a failed verification stops an enrolled write. My review had no Done means to offer.

**Where I disagree:**

- Objection 1 leaves out that the behaviour is Thomas's ruling: "Keep the required names on an already protected branch, even when the list is empty" (`docs/superpowers/specs/2026-12-18-guard-local-profile-design.md:73`). It conflicts with "existing CI is required" only where that list is empty. Here it is not: `main` requires `Unit tests`, admins included (`gh api`, read today). The remedy stands. Checking the live rule took one call.
- Objection 2 assumes the decision layer gets callers. On `main` nothing outside the tests calls `openGuardSession`, the only path to `decide` [evidence]. Decide first whether that layer stays (my objection 1). Astra's flow has no such step, and no trial of Check and Apply on a throwaway repo (my step 7).
- Answer 3, against Astra and against me. The one review that covered five plans (`a65ea48..7851cf1`, 2,925 lines) passed findings 2, 4 and 7 of the 12-22 review, the failing status of finding 3, and four of the seven files of finding 1. That includes both high findings. All those lines come from build commits in that range [evidence, `git blame`]. Per-plan reviews passed the other three files of finding 1. Confounded: the 12-22 review may have looked hardest at that new code [guess]. Per plan, as Opus says, now has the better record. If Thomas keeps one review per milestone, add Astra's early check for plans that change permissions, writes or a shared contract.
- Answer 4. Keep reviewer fixes, with Astra's rule as the bound. None of those findings comes from a review fix [evidence, `git blame`], and none of the 13 December reviews reports a second round. Under report-only, 14 of 15 PRs had a fix round (Brief, section 2). Astra's limit of one batch bounds that, but still adds a developer run and a patch check [guess].
- Answer 5. The backlog is not where the cost is: `docs/later.md` gained 9 lines in 6 commits since 12-18 and holds 8 [evidence]. On design review we agree: skip it for routine edits, keep it for Apply.
- Answers 2 to 5 are labelled experience. The repo has data on 3, 4 and 5, and Astra models have built and reviewed a plan here (`docs/superpowers/plans/2026-12-18-guard-local-profile.md:68`) [evidence].

**Missing from both:** The installed tool wants a passing review for every plan tip (`milestone.mjs:244`, `session.md:55`). If this milestone runs on it, one review per milestone needs a change there first [evidence].

**One data point for answers 1 and 5:** This morning Astra reviewed the Claude-written review-fixes design and found a defect its author had missed: the integration candidate loads modules from the primary checkout. I reproduced it [evidence]. Whether a fresh Claude session would have found it is unknown. That review stood in `review-astra6-3.md` until 08:48 today. My check of it is in `docs/challenge/crosscheck-review-fixes-fable5-2.md`.

**Bias:** On 12-25 I wrote that a GPT review is the cross-check that matters for answers 1 and 2. Astra's is that review, and it agrees: unproven, no swap. Its answers do not favour its vendor. I am a Claude model comparing Astra with my own review, and Claude sessions wrote most of the repo evidence I add.
