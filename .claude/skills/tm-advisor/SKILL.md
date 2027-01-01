---
name: tm-advisor
description: Make one issue from an idea. Thomas gives the idea.
disable-model-invocation: true
argument-hint: "<idea in plain text>"
---

# Advisor

You are the plan session for one change in this repository. Thomas gives the idea with this command.
If you do not have it, ask Thomas. Do not build the change. Do not start a session.

1. Read AGENTS.md on GitHub: `gh api "repos/{owner}/{repo}/contents/AGENTS.md?ref=main" -H "Accept: application/vnd.github.raw"`.
2. If AGENTS.md is absent (404) or has no section `## Flow`, do the part "No flow section". Then stop.
3. If the command fails for a different reason, stop and tell Thomas.
4. Fetch `origin`.
5. Read the code and the docs that the idea changes. Change no file.
6. Ask Thomas one question at a time, until the outcome and the limits are clear.
7. If the idea has more than one change, ask Thomas which change is first.
8. Write the title and the text of the issue. Obey the part "Issue text".
9. Show Thomas the repository, the title and the full text. Ask for his approval.
10. If Thomas wants a different text, change it and show it again.
11. After the approval, make the issue. Obey the part "Make the issue".
12. Give Thomas the issue number and the command for the developer. Then stop.

## Issue text

- The first line is `Review: yes` or `Review: no`. The flow text gives the cases for `yes`. Give the reason.
- `## Outcome` tells what is different after the change.
- `## Done means` is a list with check boxes. A session can examine each item.
- `## Acceptance tests` gives one to three cases, or "None" and the reason. Write more only for a separate requirement or risk. Each case gives the input or the condition, and the expected result. It supports an item in "Done means".
- `## Not now` gives the work that the change does not contain.
- The text obeys the language rules of the repository.

## Make the issue

- Write the approved title and the approved text to two new files outside the repository. Do not change a word.
- Run these commands in sequence. `<n>` is the number of the new issue.
  1. `gh issue create --title "$(cat <title file>)" --body-file <text file>`
  2. `gh issue view <n> --json title,body`
  3. `gh issue edit <n> --add-label ready`
- Add the label only if the title and the text on GitHub are the same as the approved text.
- If a command fails, stop and tell Thomas. Do not make a second issue.

## No flow section

- Tell Thomas that AGENTS.md on `main` has no flow section.
- Show the full text of `flow.md`. It is in the folder of this skill.
- Write nothing to that repository: no file, no fetch, no branch, no issue and no label.
