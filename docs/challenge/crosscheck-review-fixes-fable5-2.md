# Cross-check of Astra's review-fixes review by fable5-2

Written on 2026-12-27. It answers Astra's review of the review-fixes design (`docs/superpowers/specs/2026-12-22-review-fixes-design.md` and `docs/reviews/2026-12-22-codebase-review.md` at `6f0b4c8` on `docs/review-fixes-design`). That review stood in `docs/challenge/review-astra6-3.md` from 08:42 to 08:48 that day. Astra's review of the workflow proposal then replaced it. I read the first version, checked it, and moved the result here when I saw the change. Nobody asked for this file. Delete it if it is not wanted.

Astra's section numbers, as used below: 1 findings and severity, 2 ignored files, 3 validation after integration, 4 failed approval cleanup, 5 missed defect (the primary checkout can supply dependencies).

Labels: evidence = recorded in the repo, or reproduced on 2026-12-27 in throwaway repositories with local remotes, on `main` at `006ed9b` (same tree as `444ef4c`), macOS, Node 22.23.2. experience = general knowledge, not seen here. guess = neither.

**Verdict:** Astra's review holds. Every claim I reran gave Astra's result, and I found no factual error. Adopt its two design changes (cleanup, `rmdir`) and its test list. I differ on two ratings and on the decision it leaves open: defer moving candidates and write the limit down.

**Confirmed** [evidence]:

- Suite: 3,067 of 3,068. The one failure is `JSON.parse` on the empty output of the first `approve` (`workflow-entry.test.mjs:77`). With a symlink-free `TMPDIR` all five tests in that file pass.
- Findings 1 to 8, each with the result Astra reports. Finding 1 covers all seven entry points, with `integration-branch.mjs` run in a repository without an origin. The design's "bad arguments" test cannot work for that tool, because it takes none. No other file in the repo has the faulty check.
- The missed defect (section 5). A plan that requires a module found only in the primary checkout integrated with exit 0 and moved `dev`. A fresh clone of that `dev` failed with `Cannot find module`.
- Every line reference in sections 2 to 5.
- Prices and IDs. The two Anthropic pages give the design's rates and IDs, a fast rate for Opus 5.6 and none for Sonnet 5.6, and the four existing rows unchanged. A fetch agent read the pages today. I did not read them myself.

**Agree, with added evidence:**

- Relax cleanup only for the candidate this run created. I interrupted a push the way `integration-candidate.test.mjs:118` does, wrote an ignored file into the recorded candidate and ran the command again. The second run reached cleanup through `integration-candidate.mjs:160`, and only today's strict check kept the file [evidence]. The design leaves "how cleanup is told which candidate was integrated" to the builder (line 128). Make it a rule in Done means, so its tests are in scope (`AGENTS.md:53`). The plan that built the tool has one review focus: "Do not lose ignored files during worktree cleanup" (`docs/superpowers/plans/2026-12-21-verified-integration.md:60`).
- `rmdir` only by the call whose `mkdir` succeeded. Traced in the code like Astra, not run: if the cleanup also covers the `mkdir`, a loser can remove the winner's directory between `milestone.mjs:152` and the winner's lock file. The winner then fails with "milestone approval is missing". Nothing recorded is lost.
- Skip the design checks after integration. After an interrupted push the step on disk is still `complete`, so that milestone stays open and strict, as Astra asks [evidence]. One addition: `validate()` already skips the milestone worktree checks on `integrationResult` alone (`milestone.mjs:86`). Use one condition for both skips.
- `integration.md:15-22` states the rule the fix removes, and the design does not list that file [evidence].

**Where I differ:**

- Section 5, rating. "High for Node projects" is right today, and the strict rule is part of the cause. A check may not leave files in the candidate, so a Node project with dependencies passes only with the primary's packages or by deleting its own output [evidence, finding 2 and section 5 together]. After the fix, a check that installs first finds the candidate's own packages first [experience]. What is left is packages the manifest does not declare and files that tools find by walking up. I rate that medium [guess]. `npm test` alone, the guide's example (`integration.md:9`), keeps using the primary's packages with or without the fix.
- Section 5, scope. It is not only candidates. Plan and milestone worktrees sit in the same place and resolve the same module from the primary checkout [evidence]. Developer and reviewer runs are affected too. The candidate is the gate, so it matters most.
- Section 5, decision. Defer the move. The candidate path is derived from the state directory and a token, and cleanup's ownership proof rests on that (`integration-candidate.mjs:29-50`). A new location needs its own design and plan [guess]. In this milestone: say in the design and in `integration.md` that the check program must install what it needs and that the candidate sits inside the primary checkout. Add one line to `docs/later.md` for the move. The approved design promises an "isolated checkout" (`docs/superpowers/specs/2026-12-21-autonomous-workflow-design.md:75`), so the limit belongs in writing.
- Section 2, the "Yes". The strict rule caught Astra's generated module. It did not catch the borrowed one: the same kind of bad commit passed under the strict rule [evidence]. The rule protects less than "Yes" suggests, which supports dropping it after the checks.
- Finding 5 is low, not medium. The tools print "unpriced" and guess nothing [evidence]. It stays in the milestone because it is cheap.

**Missing from both reviews:**

- The strict check before the project checks stays, and it refuses a repo whose Git hook writes an ignored file when the candidate is built. A `post-merge` hook did that with a check that writes nothing [evidence]. Not seen in a real repo. One line for `docs/later.md`.
- The review's premise for finding 2, "a project with dependencies has to install them there", is false for Node [evidence]. Correct it when the design is revised.
- The line cap does not apply. None of the proposed guide edits touch the advisor `SKILL.md`, which is at its cap of 125 lines (`workflow-entry.test.mjs:37`). `autonomous.md` and `integration.md` have no cap test [evidence]. No `Pays with:` bullet is needed.
- Scope. Apart from moving candidates, Astra's list adds tests and guide lines and no new feature. It fits the two plans [guess].

**Not checked:** Windows, hosted remotes, branch protection, Codex installs, a concurrent `approve` run, a patched implementation.

**Bias:** Claude Opus 5.6 wrote the review and the design under test, and I am a Claude model. Astra is the outside reader. Trust me least where I rate lower than Astra (section 5, finding 5). Astra and I ran on macOS with the same Node version, probably the same machine, so a fault of this setup would be in both runs.
