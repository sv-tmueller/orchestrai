# Review by astra6-3

## Verdict

**Change.** [experience] Keep one full milestone review, but challenge any decision that later plans will depend on before they adopt it. [guess] A reviewer who independently derives a failure case from your requirements will catch more here than one who merely changes vendors and checks the plan.

## Top 3 objections

1. **Both vendors can approve the same wrong answer.** [evidence] `.claude/skills/tm-repo-guard/repo-guard.mjs` takes required checks from an existing protection rule. In `.claude/workflows/__tests__/repo-guard.test.mjs`, “an existing rule with no required checks stays that way” passes even though the fixture observes `Unit tests`. That job runs on PRs in `.github/workflows/ci.yml`. [guess] If the plan equates “set up” with “safe to release,” both agents can follow it perfectly and approve a PR where a failing job wouldn't block merging. Require the reviewer to check the original decision against the actual rule and PR result.

2. **The last plan is too late to discover what “optional” means.** [evidence] `.claude/guard/policy.mjs` distinguishes a valid policy with no enrollment from an unreadable policy. With no enrollment, an edit can return `deny` with `enforced: false` (`.claude/guard/decide.mjs`). [guess] A first plan that reduces this to one boolean could leave every subsequent caller blocking ordinary work in unguarded repos. Treating every startup error as “off” creates the opposite failure for enrolled repos. Challenge that distinction before another plan consumes it.

3. **“Small” lets the reviewer change the rules it just checked.** [evidence] `.claude/workflows/__tests__/repo-guard-skill-text.test.mjs` checks for phrases including “fresh yes” and “exact token.” [guess] A reviewer could add “Skip confirmation for a machine mark alone” to `.claude/skills/tm-repo-guard/SKILL.md` while retaining every tested phrase. The skill would now direct an unauthorized write even though the phrase test passes. Classify changes by what they authorize, including prose.

## Answers

1. **Cross-vendor advantage?** [guess] Unknown. A fresh same-vendor session also removes the developer's narrative. Use a fresh session of the strongest available model as the baseline. Neither freshness nor a vendor change removes a shared error in the acceptance criteria.
2. **Swap roles?** [experience] No blanket swap. Keep Claude planning and developing and use Codex as the initial reviewer for continuity. A swap changes both the defects introduced and the reviewer’s ability to find them.
3. **Review frequency?** [experience] Once per milestone, plus a focused check before dependent work only if a plan changes permissions, writes or a shared contract. Skip that extra check when there’s no dependent plan.
4. **Who fixes?** [experience] Reviewer reports. Resume the responsible developer for one batch. The reviewer checks only the patch and regression evidence. Thomas decides any remaining blocker or wrong direction. No new general review.
5. **First cut?** [experience] Drop the automatic backlog pass. “Everything else” still pays agents to generate, explain and preserve distractions. Save a concrete deferred risk in local Markdown only if it warrants a later decision. Skip separate design review for routine edits, but keep it here because Apply changes GitHub protection.
6. **Missing?** [evidence] `.claude/tools/milestone.mjs` currently requires an explicit pass on the exact plan tip. [experience] Preserve that precision at milestone level. Record the reviewed base and head, any verified fix and the final tested head. Reserve tests plus self-review for edits with no behavioral effect. Keep the PR and CI for those too.

## Recommended flow for this milestone

1. [experience] **Thomas and Claude** define outcomes in local Markdown outside `tm-advisor`. Keep issues as an idea inbox. [evidence] `NEW-PROJECT-SETUP.md` describes the guard as advisory and separates the machine mark from enrollment.
2. [experience] **Fresh reviewer** challenges only blocking assumptions about optional setup, approval and required CI. **Thomas** resolves them before approving the design.
3. [experience] **Claude** writes sequential local plans. **One developer sub-agent per plan** tests and implements each, checking that ordinary work succeeds without guard setup and failed verification stops an enrolled write.
4. [experience] **Reviewer** checks any risky decision before another plan relies on it.
5. [experience] **Fresh reviewer** derives counterexamples from Thomas’s decisions first, then reads the plans, full milestone diff, relevant callers and tests without developer reasoning. Report only demonstrated bugs, security risks, missed requirements or broken tests. Give the trigger and consequence.
6. [experience] **Developer and reviewer** handle one correction batch as above. **Developer** runs `npm test` on the final result.
7. [experience] **Thomas** approves one milestone PR into protected `main` only after verifying existing CI is required and green on the final candidate, even without the guard.

## Where I may be wrong

[guess] As an OpenAI model, I may overvalue Codex as an independent critic and underestimate the cost of switching CLIs. [evidence] The brief supplies no rebuild plan, diff, review results or paired performance data. I did not verify live branch settings.

[experience] For three milestones, give fresh Claude and Codex reviewers the same frozen risky diff, prompt and time limit once each. Have Thomas judge anonymized findings before fixes. Track unique confirmed blockers, false alarms, escaped defects, rework minutes, elapsed time and subscription limits hit. Record tokens by host where available (`.claude/skills/tm-advisor/completion.md`). Keep a vendor handoff only if its extra catches justify the delay. Three comparisons can guide that choice without isolating vendor from model strength.
