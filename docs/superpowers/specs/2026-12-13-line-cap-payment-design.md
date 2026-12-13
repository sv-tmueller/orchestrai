# Line-cap payment design

Date: 2026-12-13. Status: approved by the owner (refinement interview, batch
#693, issue #694).

## Intent

Three files carry a line-cap test and are full or close to it:
`.claude/skills/tm-kickoff/SKILL.md` (198 lines), `.claude/skills/tm-advisor/SKILL.md`
(198) and `.claude/team-guide.md` (187), each against `< 200`. `light-flow.md`
was at 138 against `< 140`. Every edit at a cap has been paid for by tightening
some other sentence. In PR #692 those trims changed the meaning of three rules
before review caught them.

This design writes the payment rule into this repo's `AGENTS.md`, drops the cap
on `light-flow.md`, and records the reasons. No plugin file changes.

## Decisions

1. **The caps exist to stop rule creep, not to save tokens.** The kickoff skill
   is about 2,700 tokens, read from cache per lead turn, against 2.2M
   cache-read tokens for the lead in the last run. A line count does not
   control tokens either: across #678 to #692 the kickoff skill stayed at 198
   lines and grew from 10,380 to 10,807 bytes.

2. **An issue that adds lines to a capped file names its payment.** The team
   may pay only by deleting a named rule or by replacing named text with a
   script. Rewording a rule the issue does not name is not allowed. Raising a
   cap is the owner's decision alone. Reason: unnamed trims are where the
   meaning of a rule drifts, and nobody reviews a sentence the issue never
   mentioned.

3. **Moving text to a reference file is not payment.** Only a script counts.
   Reason: text the lead must still read is the same creep at another address.

4. **Headroom now comes from deleting the duplicate label block** (a separate
   package). The wave-end sweep script stays unbuilt, as the next named payment
   for the kickoff skill.

5. **`light-flow.md` loses its `< 140` pin.** Reason: it mirrors the skills, so
   it has no payment of its own, the lead is not told to load it, and the pin
   was never in the 2026-11-25 spec.

6. **The rule lives in the Guardrails section of this repo's `AGENTS.md`,
   nowhere in the plugin.** Reason: the capped files are template machinery and
   are only edited here.

7. **The cap keeps counting lines, at `< 200`.** Reason: a byte cap would stop
   more creep but would make every small wording fix name a payment.

## Rule as written

A change that adds lines to a file with a line-cap test has a `Pays with:`
bullet in its Approach. The bullet names the rule it deletes or the text a
script replaces. Nobody rewords a rule the issue does not name to make room. A
seat that cannot fit the change reports `NEEDS_CONTEXT` with the line
arithmetic. Raising a cap is the owner's decision.

## Non-goals

- A byte cap, or any change to the number 200.
- Wording in `process-core.md`, `team-guide.md`, the skills or `developer.md`.
- The wave-end sweep script.
