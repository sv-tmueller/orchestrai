---
name: tm-persistent
description: Complete an approved project plan in Codex. Only Thomas starts this skill in Persistent mode.
disable-model-invocation: true
argument-hint: "<approved project plan>"
---

# Persistent session

Thomas activates Persistent mode before he starts `tm-persistent` in Codex.
Do not activate Persistent mode.
Make sure that Persistent mode is active in this session.
If this session cannot use Persistent mode, tell Thomas to activate Persistent mode in a compatible session.
In that case, stop before work on an issue.
If the mode is off or you cannot check it, give the same message and stop.

Thomas must approve the outcome, scope, limits and stop conditions before work starts.
If his approval is absent or unclear, stop and ask him for it.

Read the section `## Flow` of AGENTS.md on GitHub on `main`.
If the read fails, tell Thomas and stop.
If the section has no exception for `tm-persistent`, tell Thomas and stop without a write.

Use GitHub as the source of truth for issues, branches, pull requests, checks and results.
Before each role, compare the work on GitHub with the approved plan.
Continue from the last result. Do not make a second issue or pull request for the same change.
Give each role the approved scope, limits and stop conditions.

Stop before work outside the approved scope.
If you reach a limit or a stop condition, stop.
If a rule calls for input from Thomas, stop.

## Plan

Start a plan session with `tm-advisor` (`../tm-advisor/SKILL.md`).
Give it the approved plan as the answer to the questions about the outcome, limits and order.
If the plan leaves a necessary decision open, stop and ask Thomas.

The advisor puts the changes in order of dependency and writes one issue for the next change.
For the title, text and acceptance tests, use the plan approval only if each part obeys the plan.
If a part is outside the plan, stop before you publish the issue.
Only the plan session adds the label `ready` after it checks the title and text on GitHub.

## Build and review

Give the issue number to each developer and reviewer in place of Thomas.
Wait for the result of each role before you start the next session.
Keep all test, review, return, merge and stop rules of the flow.

1. If the issue has the label `ready`, start `tm-developer` (`../tm-developer/SKILL.md`) in a new session. Otherwise, stop.
2. Keep one branch, one worktree and one pull request for the issue.
3. After a developer pass with `Review: no`, let the developer do the merge.
4. For each other developer pass, start a new session for `tm-reviewer` with `../tm-reviewer/SKILL.md`.
   - Do not copy the session history. Do not give the reviewer the developer notes.
   - The reviewer reads the issue first. If you cannot start an independent review, stop.
5. For a return, start `tm-developer` on the same branch in a new session.
   - After its pass, repeat step 4. Obey the limits for the second review.
6. After a review pass, let the reviewer do the merge.
   - In both cases, merge only the tested commit when each check is green.
7. Make sure on GitHub that the merge is complete and the issue is closed.
8. If the plan has more work, go back to "Plan" for the next change.

## Report

At a stop on an issue, obey the part "Stop" of the flow.
Give Thomas a report at a stop or at the end of the plan.
Use GitHub to list the completed issues, pull requests, test results and open work.
