# Report a completed milestone

After remote integration is verified, say the milestone is done. Name the
changes, the verified integration commit, the checks and anything still
unverified. Report elapsed time and measured usage for the milestone.

Prepare an offline JSON input with the milestone's start and end timestamps.
Use ISO timestamps with a timezone. The usage window includes the start
and excludes the end. Use files scoped to the milestone. If another
milestone shares a transcript, supply only its own records and any context
needed to interpret them. Include lead and worker records where available.

```json
{
  "start": "2026-12-21T10:00:00Z",
  "end": "2026-12-21T11:00:00Z",
  "coverage": "partial",
  "sources": [
    { "host": "claude", "file": "/absolute/path/to/lead.jsonl" },
    { "host": "claude", "file": "/absolute/path/to/agent-worker.jsonl" },
    { "host": "codex", "file": "/absolute/path/to/rollout.jsonl" }
  ],
  "humanEstimate": { "minutes": 120, "basis": "Time on a comparable manual build" }
}
```

```bash
node "$plugin/tools/completion.mjs" /absolute/path/to/usage-input.json
```

Use the selected Claude session and its worker transcripts under
`<project>/<session>/subagents`. Use the selected Codex rollout and
available worker rollouts from the host's session store. For an excerpt
without its session metadata or turn context, supply the matching
`sessionId` and `model` on the Codex source. Supply the model only when it
is known. Set coverage to `complete` only when all relevant sources are
accounted for. Keep transcript files local. Output contains totals by
host and model and the count of distinct usage events.

The Claude reader counts assistant message IDs and keeps cache reads
and writes separate from uncached input. The Codex reader uses
`last_token_usage` and removes included cache reads from input. It uses
cumulative usage snapshots to identify repeated events within a session
when available. Include metadata and events in transcript order.
Wall time is the difference between the milestone timestamps, including
when workers overlap. Give an estimated human effort saved only when a
human baseline has a stated basis.

Quote USD and EUR as dated API-equivalent estimates. Report partial
coverage, unpriced models and unavailable conversion where indicated.
The totals cover priced events only. An optional `rates.claude` or
`rates.codex` replaces that provider's table. Use the same schema as
`token-prices.json` or the `codex` table in `completion-rates.json`,
including `source` and `retrieved`. An optional `fx` uses `date`,
`source` and `usdPerEur`. Set `fx` to null if no dated conversion
is available.

## Preview and release

From the repository, fetch and verify the release candidate with:

```bash
node "$plugin/tools/release-preview.mjs" preview
```

Show the repository and the full `main..integration` range pinned to the
returned `base` and `head`. Show the milestone files and their included
commits, all other commits, and local milestones still excluded. If there
are no pending commits, report that and stop. Otherwise ask Thomas,
"Release these changes to main?"

A decline leaves integration intact. Stop without opening or merging a PR.
If Thomas approves, record his decision with the exact `repository`, `base`
and `head` from the shown preview in a local JSON file. Use the same approval
for handoff and post-merge verification. A branch name or prior approval
cannot authorize a changed tip.

```json
{
  "decision": "approve",
  "repository": "<repository from preview>",
  "base": "<main SHA from preview>",
  "head": "<integration SHA from preview>"
}
```

```bash
node "$plugin/tools/release-preview.mjs" handoff /absolute/path/to/decision.json
```

Pass the approved result to the host's checked milestone PR process. Open
or reuse the PR from the approved integration branch to `main` in the
approved repo. Wait for required checks, reviews and branch protections.
Rerun the handoff immediately before merging. Check the PR targets the
approved repository and base and that its head is the approved SHA. If
either tip changed, show a fresh preview and ask again. Merge using a
merge commit with the approved head pinned. Do not enable a deferred
merge, bypass checks or push to main.

After the merge, fetch and verify the approved main SHA is the first
parent and the approved integration SHA the second parent of a
two-parent merge on main's first-parent history.

```bash
node "$plugin/tools/release-preview.mjs" verify /absolute/path/to/decision.json
```

Report the verified merge SHA. If verification fails, report the discrepancy
and hold any action that relies on a verified release.
