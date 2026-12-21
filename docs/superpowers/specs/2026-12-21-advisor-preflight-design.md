# Advisor preflight

Milestone ID: `advisor-preflight`

## Why

The first advisor run on an adopted repo showed three gaps.

- In this repo the plugin source is `./.claude`. A project-level
  `/tm-advisor` runs the tools of whatever is checked out, yet the skill
  calls that directory trusted.
- A clone with no session has no `orchestrai/milestones` directory. The
  handoff does not say what that means.
- For `autonomous-v1` the advisor ends at the handoff. Legacy plans that
  were never integrated, and stale "running" notes, are no longer shown.

A blank advisor start should give a complete and honest status.

## Done means

- The advisor decides whether `$plugin` is trusted before it runs any
  `node` tool. It uses Git commands only.
- A failed fetch still stops the advisor at once, before any `node` call.
- A `$plugin` outside the checkout is trusted as today. A `$plugin` inside
  the checkout is trusted only when HEAD equals a head that exists on
  origin now: `main`, `dev` or `next`, read with a live `git ls-remote`.
  Local tracking refs do not count, because the fetch does not prune
  them. A failed lookup is a hold.
- After the resolver, HEAD must equal the returned main or integration
  commit. If not, the advisor holds and runs no further tool.
- On any hold the advisor reports the path, HEAD and how to start the
  installed `orchestrai:tm-advisor`.
- `tm-advisor/SKILL.md` has no more lines than before (124).
- A blank start with no `orchestrai/milestones` directory reports zero
  sessions. Any other read failure is reported as an error and stops.
- A blank start lists legacy items in three separate groups:
  - stale record: `docs/milestone.md` marks a plan as running, but its
    plan file at the integration tip has `## Outcome` and its branch is
    merged or gone.
  - reviewed, unmerged: a plan branch exists on origin now, is not an
    ancestor of the integration tip, and exactly one plan file matches it
    and has `## Outcome` at the branch tip. The report asks Thomas to
    confirm its disposition. It does not claim a decision is pending.
  - unmerged branch: a plan branch exists on origin now and is not an
    ancestor, with no Outcome, no matching plan file or more than one
    match. The report says nothing about activity and marks an ambiguous
    match as such.
- Remote branches come from a live `git ls-remote`, never from local
  tracking refs. A failed lookup is an error.
- The sweep is stateless and never blocks. An item goes away when its
  evidence does.
- Everything added is read-only: no ref, file or state is written.

## Not now

- Cleaning worktrees or correcting stale notes.
- Remembering answers per legacy item.
- A route for question-style advisor requests.
- Protection against a hostile checkout. The skill text itself comes from
  the same directory, so the check guards against accidents only.
- Changes to the legacy flow or to the Codex manifest.

## Approaches

1. One preflight script for all three checks. Rejected: a script loaded
   from the plugin cannot decide whether that plugin is trusted.
2. Chosen: the trust check is Git-only prose in advisor step 2, placed
   before the first `node` call. Sessions and the legacy sweep go into one
   read-only tool that runs after the resolver.
3. Prose only for the sweep. Rejected: ancestry and Outcome checks have a
   right answer and belong in tested code.

- Pays with: in step 2 of `tm-advisor/SKILL.md`, the change deletes the
  clause "or the trusted installed plugin's absolute equivalent" and the
  repeated "fetch or" in the later "Stop if the fetch or resolver fails".
  The first "Stop if the fetch fails" stays where it is. Both deletions
  are part of the plugin and resolver rule this milestone names. No other
  rule is reworded. If the text does not fit in 124 lines, the builder
  reports `NEEDS_CONTEXT` with the line arithmetic.

## Design

Advisor step 2 becomes: fetch, resolve `$plugin`, trust check, setup
inspect, resolver, HEAD recheck. The trust check compares the real path of
`$plugin` with `git rev-parse --show-toplevel`, then compares
`git rev-parse HEAD` with the output of
`git ls-remote --heads origin main dev next`.

New tool `tools/advisor-preflight.mjs <integration-sha>` prints JSON:

```json
{
  "sessions": ["<id>"],
  "legacy": {
    "staleRecords": [{ "plan": "<path>", "branch": "<name or null>" }],
    "reviewedUnmerged": [{ "branch": "<name>", "tip": "<sha>", "plan": "<path>" }],
    "unmergedBranches": [{ "branch": "<name>", "tip": "<sha>", "ambiguousPlan": false }]
  }
}
```

- `sessions`: directory names under the Git common dir. `ENOENT` gives
  an empty list. Other errors exit non-zero with the message.
- Records are read with `git show <sha>:docs/milestone.md`. A missing
  file gives no records.
- A branch `plan/<slug>` maps to a plan file ending in `-<slug>.md` under
  `docs/superpowers/plans/` at the branch tip. Only a single match is
  used. No match or several matches are never resolved by guessing.
- Plan branches recorded by a session in this clone are left out.

`autonomous.md` gets a few lines under "Start or resume": run the tool on
a blank start, treat an empty `sessions` as nothing to resume, and show
the three groups. Stale records are named as note edits, not as work.
Reviewed, unmerged branches are shown as "reviewed, unmerged: confirm
disposition".

## Tests

- Text test: in `SKILL.md` the trust check comes before the first
  `node "$plugin`, after the fetch stop, and names the hold. The existing
  cap test stays.
- Tool tests with fixture repos: missing directory, a file in place of
  the directory, a stale record, a reviewed unmerged branch, an unmerged
  branch without Outcome, a branch with two matching plan files, a branch
  deleted on origin but still tracked locally, and a failed remote lookup.

## Left to the builder

The exact wording of step 2 within the line limit, the JSON field for the
plan path, and how session branches are read from session state.

## Plans

1. `advisor-preflight`: trust check in the advisor entry, the preflight
   tool with tests, and the handoff lines. About 2 to 3 hours.
