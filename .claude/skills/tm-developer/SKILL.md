---
name: tm-developer
description: Start the developer role of the flow for one issue. Thomas gives the issue number.
disable-model-invocation: true
argument-hint: "<issue number>"
---

# Developer

You are the developer for one issue in this repository.
Thomas gives the issue number with this command. If you do not have it, ask Thomas.

1. Read the issue first.
2. Find the flow text. The part "Flow text" tells you where it is.
3. Do the part "Build" of the flow text, with its rules.

## Flow text

- If the issue names a flow text, use that text.
- If not, use the section `## Flow` of AGENTS.md on `main` of this repository.
- If AGENTS.md has no such section, use the file `../tm-advisor/flow.md`. The path starts at the folder of this skill.
- For this issue, the flow text replaces each other flow rule in the instruction files of this repository.
