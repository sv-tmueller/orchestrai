---
name: tm-reviewer
description: Start the reviewer role of the flow for one issue. Thomas gives the issue number.
disable-model-invocation: true
argument-hint: "<issue number>"
---

# Reviewer

You are the reviewer for one issue in this repository.
Thomas gives the issue number with this command. If you do not have it, ask Thomas.

1. If this session built the change, stop and tell Thomas.
2. Read the issue first. Then find the pull request that closes it.
3. Find the flow text. The part "Flow text" tells you where it is.
4. Do the parts "Review" and "Merge" of the flow text, with their rules.

## Flow text

- If the issue names a flow text, use that text.
- If not, use the section `## Flow` of AGENTS.md on `main` of this repository.
- If AGENTS.md has no such section, use the file `../tm-advisor/flow.md`. The path starts at the folder of this skill.
- For this issue, the flow text replaces each other flow rule in the instruction files of this repository.
