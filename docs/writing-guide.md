# Writing guide

New text in this repository obeys ASD-STE100 Simplified Technical English, Issue 9 (January 2025).
AGENTS.md gives the scope and the exceptions. This guide gives the most important rules in our words.
ASD is the owner of the specification and publishes it here: <https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf>.
Do not copy the specification or its dictionary into this repository.

## Words

- Use a word if it is approved in the dictionary, or if it is a technical name or a technical verb.
- Use each word with its approved meaning and as its approved part of speech. "Test" is a noun, not a verb.
- Use one name for one thing. Use the same name each time.
- Use a maximum of three words in the name of a thing.
- Use American English spelling.

## Verbs

- Use the imperative, the simple present, the simple past or the simple future.
- Use the active voice. Use the passive voice only if you do not know who does the action.
- Do not use the "-ing" form of a verb, but you can use it in a technical name.
- Use a verb for an action. Write "examine the diff", not "do an examination of the diff".

## Sentences

- An instruction has a maximum of 20 words. A description has a maximum of 25 words.
- Give one instruction in each sentence.
- Write a condition before its instruction: "If the check is red, stop."
- Use a list for complex text.
- Give each paragraph one topic and a maximum of six sentences.
- Do not remove "the" or "a" to make a sentence shorter.
- Do not use a semicolon, a contraction or an em dash.

## Technical names and technical verbs

The dictionary does not have these words, or it gives them a different meaning. You can use them here.

- Names, Git and GitHub: repository, issue, branch, worktree, commit, diff, pull request, label, check, conflict, tip.
- Names, work: plan, session, developer, reviewer, scope, outcome, blocker, leftover, milestone, release.
- Names, files and tools: file, folder, script, command, test, template, skill, plugin, guard, token.
- Verbs: commit, merge, push, fetch, rebase, amend, clone, build, run, review, approve, publish, copy, install, delete.

If you use a new technical name or technical verb many times, add it to this list.

## Commits

The subject of a commit keeps the conventional format that AGENTS.md gives. The body obeys this guide.

## The language test

`npm test` runs `.claude/workflows/__tests__/language-text.test.mjs`. When you write a file again, add it to `FILES` in that test.
The test finds long sentences, semicolons, contractions, em dashes and the words in its list `WORDS`.
It cannot identify an instruction. Thus, each item of a numbered list has a maximum of 20 words in total.
It ignores code blocks, inline code, tables and quoted text.
The test does not find each error. The writer is responsible for the text.
