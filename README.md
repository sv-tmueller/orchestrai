# OrchestrAI

Thomas uses OrchestrAI to build changes in personal repositories with Claude Code
or Codex. Both hosts read the same local workflow in [AGENTS.md](AGENTS.md).
The plugin supplies skills. The target repository selects the workflow.

## Install

In Claude Code run:

```text
/plugin marketplace add sv-tmueller/orchestrai
/plugin install orchestrai@orchestrai
```

In a shell with Codex CLI run:

```sh
codex plugin marketplace add sv-tmueller/orchestrai
codex plugin add orchestrai@orchestrai
```

Enable Superpowers on the host for brainstorming, writing-plans and
executing-plans. Follow the [personal project setup](NEW-PROJECT-SETUP.md)
to select local flow and preview guard changes.

## From idea to milestone

1. Read the milestone and feedback. Agree on the change. Branch from `next`
   before committing a design. The owner approves the design, then the plan.
2. One developer executes the plan test-first and pushes after each task.
   One reviewer checks the branch against its starting commit and fixes only
   failures of the agreed outcome, crashes or data loss. Record the outcome.
3. The owner tries the build and merges kept plans into `next`. Open one milestone PR
   from `next` to `main`, run the full suite, wait for required checks and merge
   with a merge commit. Each plan branch stays available without its own PR.

For an obvious low-risk edit, show the exact change for approval, make it on
its own branch, verify and report. This skips the design, plan and review.

The sections below cover the older issue workflow and its host adapters.
Use them only when the owner requests that workflow.

## Legacy issue workflow (explicit opt-in)

The issue workflow uses the legacy adapter for each host (`docs/architecture/light-flow.md`).
Models are abstracted through tiers
(judgment, worker, lead); each host's adapter table maps tiers to concrete
models. The lead session routes every handoff; role agents never call each
other.

```mermaid
graph TD
    H["Human<br/>files and sizes issues, merges PRs the lead did not queue"] --> L
    L["Lead - main session<br/>lead tier (high)<br/>routes every handoff"]

    L -->|"1 implement"| D["developer<br/>worker tier (high)<br>TDD - draft PR"]
    D -.->|"branch + PR"| L
    L -->|"2 review, only if the gate says so"| R["reviewer<br/>judgment tier (xhigh)<br/>read-only - spec then quality"]
    R -.->|"verdict"| L
    L -.->|"fix loop"| D
    L -->|"on demand"| A["architect<br/>judgment tier (xhigh)<br/>read-only - splits, arbitration"]
    A -.->|"split / ruling"| L
    L -->|"on demand"| F["fact-checker<br/>worker tier<br/>read-only - audits claims"]
    F -.->|"grounded / ungrounded"| L
    L -->|"on demand"| DW["docs-writer<br/>worker tier<br/>gap analysis + author docs"]
    DW -.->|"files written"| L
    L -->|"on demand"| P["perf-investigator<br/>worker tier<br/>measurement-only - baseline and target"]
    P -.->|"baseline / bottleneck / target"| L

    L -->|"3 ready PR"| G[("GitHub<br/>issue bodies, review comments, labels")]
    G -->|"4 merge: queued by the lead, or human"| H
```

Detailed diagrams: `docs/team-architecture.md`. Adapter interface:
`docs/architecture/adapter-interface.md`.

### Flow rules

The full text is `docs/architecture/light-flow.md`; these are the points a
reader needs first.

- **The plan is the issue body.** Its `## Approach` section is the only plan.
  No sub-plan comment is posted.
- **Review gate.** A reviewer runs for a `size:M` or larger issue, for a diff
  that touches `.claude/agents`, `.claude/skills`, `.claude/workflows`,
  `.github/workflows`, a dependency manifest or a lockfile, or after a
  `DONE_WITH_CONCERNS` report. Otherwise the lead reads the developer's
  CHECKS line and ships.
- **Fix rounds.** At most 2, then the package parks as `needs-human`.
- **Merge gate.** The default branch requires the CI checks plus
  `orchestrai/review`, which the lead posts after an approval (or with
  `not required (size S)`). The branch does not have to be up to date. On a
  repo that is set up for auto merge (the setting on, plus branch protection
  or a ruleset) the lead queues the merge; elsewhere the PR waits for a human
  merge. A Sonnet-fallback `APPROVE` ships like an Opus one.
- **Labels.** `size:*`, `in-progress` and `needs-human`, nothing else.
- **Worktree cleanup.** At wave end the lead prunes finished agent worktrees
  whose commits are on origin. Mechanics: `.claude/skills/tm-kickoff/SKILL.md`,
  "Wave end".

Worktree cleanup, auto merge, and capped seat reports apply to Claude Code only for now; Hermes and Codex
mirroring is pending. On Hermes the pipeline driver
(`.claude/adapters/hermes-pipeline.mjs`) follows the light flow
(`docs/architecture/light-flow.md`): a developer, a reviewer only when the
review gate says so, and at most 2 fix rounds.

## Components

- `.claude/agents/` - 6 role agents (architect, developer, reviewer,
  fact-checker, docs-writer, perf-investigator). Each pins a tier, not a
  model name.
- `.claude/adapters/` - the portable adapter layer. Adapter tables
  (`claude-code.json`, `hermes.json`, `codex.json`) map tiers to concrete
  models per host. Role prompt templates (`prompts/<role>.md`) carry the
  host-neutral job descriptions and report contracts.
- `.claude/workflows/__tests__/` - the unit tests that `npm test` runs.
- `.claude/skills/` - slash commands: `/tm-kickoff` (runs the light flow),
  `/tm-advisor` (batch advisory), `/tm-grill-me` (plan stress-test),
  `/tm-repo-guard` (guard check and apply, CI setup included, for your repos),
  `/tm-security-audit` (security review and full audit, vendored from Cloudflare).
  Hermes variants ship as
  `SKILL.hermes.md` alongside the Claude versions; `tm-kickoff` becomes
  the `orchestrai` skill, which runs the pipeline driver
  `.claude/adapters/hermes-pipeline.mjs`, and `tm-advisor` becomes the
  `tm-advisor` skill on Hermes.
- `.claude/team-guide.md` - team process guidance (agent roster, advisor
  model, model policy, how to pick up a task).
- `docs/architecture/light-flow.md` - the flow itself: advisor, issue body,
  kickoff, review gate, merge gate, resume.
- `.claude/process-core.md` - neutral rules (issues, branches, sizing,
  commits, tests, CI, writing style). Load it for an explicit issue run.
- `AGENTS.md` - the repo's orientation for every harness and seat (what the
  repo is, where decisions live, code style, layout, useful commands).
  `CLAUDE.md` is a thin import of it.
- `NEW-PROJECT-SETUP.md` - once-per-repo adoption checklist.

## Legacy issue workflow guard

Claude Code only. Auto merge is safe only on a repo where nothing can reach the
default branch without passing the checks. `/tm-repo-guard` reads your repos
against that rule and, on your yes, sets one repo up. Details:
`.claude/skills/tm-repo-guard/SKILL.md`.

It works from any folder: every call names its repo, so it reads nothing from
the current folder. It looks at the repos your own GitHub account owns and skips archived ones.
Repos owned by an organization are never touched.

### What "set up" means

A repo is set up when all of these hold on its default branch:

- Branch protection is on, and a PR is required.
- No approving review is required (the pipeline merges without one).
- Force pushes and deletion are off.
- The rule applies to admins too, so admin pushes and merges are stopped as
  well. An admin can still edit or remove the protection itself.
- A PR does not have to be up to date with the default branch before it merges.
- Auto merge is on and squash merge is allowed.
- The required checks match the rule below.

**The rule for required checks.** Every check that showed up on the newest
finished PR becomes required, whoever runs it: the repo's own CI or an outside
service. The `orchestrai/review` status is left out of this rule; the
label rule below covers it. The same rule holds on every repo. The newest finished PR is the
highest-numbered non-draft PR among the last ten (open, merged or closed)
whose checks have all finished. A PR from the `orchestrai/ci-setup` branch (the
one Apply opens to add the CI workflow) counts only once it is merged and
`.github/workflows/ci.yml` is on the default branch. Skipped
checks do not count. A check that only
older PRs ran is no longer required, and the report lists it as "not required:
no longer runs".

On a repo with the pipeline labels (`in-progress` and `needs-human`), the
status `orchestrai/review` is required too. Apply creates the six flow labels
on every repo, so after one Apply the status is required everywhere, except where Apply refuses.

Hand-made PRs on a set-up repo follow the same rule. They need every required
check to pass, and on a repo with the pipeline labels they also need the
review status on their head, like any other PR. Without it the PR waits
until you post it on the PR's head. `/tm-repo-guard statuses <repo> <pr>`
prints the PR's head commit and the commands that record the review status on
it and queue the merge. You run them in your own shell; the command never does.

### Check

`/tm-repo-guard` with no argument reads every repo you own and prints one
state per repo. It never writes.

- `set up`: nothing to change, except that Check does not count missing flow
  labels. Apply creates them on a repo that reads `set up` without them.
- `not set up`: the `missing` line lists what is off. It also says `needs CI
  first` when the repo has test files but no finished, non-draft PR has run a
  check. Run `/tm-repo-guard apply <repo>`: it adds the CI first.
- `blocked`: branch protection is not available on the current plan. Private
  repos need a paid GitHub plan for it.
- `could not read`: GitHub refused a read. The command exits 1 and does not
  retry.

After the repos, Check lists your Claude Code config dirs: `~/.claude` and each
`~/.claude-<name>` that has a `projects` folder, plus the one in
`CLAUDE_CONFIG_DIR` if it is set. For each dir it shows four facts: whether the
orchestrai plugin is installed for your user, whether auto update is on for its
marketplace, whether bypass is the default mode in that dir's `settings.json`,
and whether the installed copy is the newest commit. It reads the plugin files
and `settings.json` in each dir and makes one GitHub read for the newest
commit. It changes nothing, and it never writes the bypass setting. To switch
auto update on, use `/plugin` in that dir. A dir it cannot read says `could not
read`, and the command exits 1. Right after a merge, a copy stays behind until
auto update runs in that dir.

The bypass fact reads `permissions.defaultMode` in `settings.json`:

- `bypass default on`: the mode is `bypassPermissions`. In the probe
  (`docs/research/2026-11-11-hook-denial-in-bypass-probe.md`, row 7), sessions
  started with such a dir and no mode flag or `--settings` ran in bypass. That
  the mode came from `settings.json` is an inference there, and Check does not
  test it.
- `bypass default off`: the file has no default mode, or names another one
  (`bypass default off (default mode auto)`). With no file it says `(no
  settings.json)`.
- `bypass default unknown`: the file could not be read, is not valid JSON or
  has an unexpected shape. The command exits 1. The line never quotes the file.

A dir with bypass on and no plugin gets a `warning:` line. The guard ships in
the plugin, so it would not load there. The same warning appears when the plugin
is installed but switched off for your user with `"orchestrai@orchestrai":
false` under `enabledPlugins` in that `settings.json`. A warning does not
change the exit code. Check reads only the `orchestrai@orchestrai` copy: a
synced copy is not seen, so the warning can fire where a synced copy would load
the guard, and project settings can switch the plugin per repo and are not read.

Check cannot see a bypass launch flag (`--permission-mode bypassPermissions`,
`--dangerously-skip-permissions`), a shell alias or function that adds one, a
`--settings` flag that sets `defaultMode`, or managed settings. A line that says
`bypass default off` therefore does not mean a session there never runs in
bypass. A last `note:` line says so.

Each repo also shows its visibility, protection, auto merge, squash merge,
required checks, whether it has the pipeline labels, the test file count and
the checks seen on the last ten PRs. One of two flags can appear. Both mean the
repo has no test files:

- `no tests, short track off`: CI runs, but there are no tests.
- `agent verdicts only, short track off`: no CI and no tests. On a repo with
  the pipeline labels, the review status is then the only gate.

The flags only mark the repo in the report. The light flow has no short track
and does not act on them.

### Apply

`/tm-repo-guard apply <repo>` changes one repo at a time. Give the name or
`owner/name`. It refuses a repo that is not owned by your own account, an
archived repo, a blocked repo, and a repo that requires signed commits (the
protection write could reset that).

1. It first prints a plan: the changes, the required checks after apply, the
   GitHub writes it will make (the six flow labels, then branch protection,
   then repo settings, only those that are needed), and a confirm token that
   covers those exact writes.
   When it cannot tell which install and test commands the CI should run, it
   asks you for them first.
2. It asks you in the session whether to apply. Only your own yes to that
   question counts.
3. On yes, it runs the same command with the token. If anything changed since
   the plan was shown (a new PR, a setting flipped by hand), the token no
   longer matches and nothing is written. Run the plan again to get a new one.
4. It prints the repo's state as GitHub holds it afterwards.

On a repo that has test files but no finished CI run, the same steps add the
CI first. The plan shows the generated `ci.yml`. On yes, Apply creates the
labels (as it does on every repo), turns on auto merge and squash merge, opens a PR from
`orchestrai/ci-setup`, waits up to 20 minutes for the `tests` check, merges the
PR and only then writes the protection. If a check fails or the wait runs out,
the PR stays open; run Apply again and it resumes from the open PR. If the PR
turns into a draft, changes its base, or a second open PR from
`orchestrai/ci-setup` appears during the wait, Apply stops with exit 2 and the
PR stays open. The next Apply refuses until the PR is ready for review, its
base is the default branch again, and it is the only open PR from
`orchestrai/ci-setup`; then it resumes. An exit 2 with a
new confirm token means the merged PR ran other checks than the plan expected,
or the repo changed during the wait. Ask again with the new token. If the repo
starts requiring signed commits during the wait, Apply stops after the merge
without a token and writes no protection, because the write could reset that
setting.

A repo that is already set up, with its six labels in place, prints "set up,
nothing to change" and asks nothing. A set-up repo that lacks `in-progress` or
`needs-human` does not yet require `orchestrai/review`, so its plan keeps the
"not set up" header and lists `required check: orchestrai/review` and a PUT
next to the label writes. The header reads "labels to create or fix" when the
review check is already required and the only gap is labels (missing, or with
another color or description). Protection settings the guard does
not manage are carried over, not reset. Apply also removes any required check
that is no longer in the list.

### When a required check stops reporting

If a required check is renamed or retired, no PR can report it, so PRs wait
and do not merge. Run Apply again. The newest finished PR now decides the
list, so the old check drops out and the new one comes in.

## Legacy issue workflow on Claude Code

### Install

Via the marketplace (recommended):

```text
/plugin marketplace add sv-tmueller/orchestrai
/plugin install orchestrai@orchestrai
```

Installs the agents and skills under the `orchestrai` namespace
(e.g. `/orchestrai:tm-kickoff`). For an explicit issue run, load the process docs in that session:

```text
@plugins/marketplaces/orchestrai/.claude/process-core.md
@plugins/marketplaces/orchestrai/.claude/team-guide.md
```

The `developer` agent depends on the superpowers plugin:

```text
/plugin marketplace add anthropics/claude-plugins-official
/plugin install superpowers@claude-plugins-official
```

Alternatively, copy the whole `.claude/` tree into your repo if the team
must be committed rather than installed from the marketplace.

### Use

```text
/tm-kickoff 42          # run the light flow on issue #42
/tm-kickoff 42 43 44    # run a wave of issues (up to 3 concurrent)
/tm-advisor <need>      # refine a need into a batch, then run it
/tm-repo-guard          # report each owned repo's guard state (apply <repo> asks first)
/tm-repo-guard statuses <repo> <pr>  # print the commands that record the review status by hand
```

`/tm-repo-guard` is explained under "Repo guard" above.

### Model config

The adapter table at `.claude/adapters/claude-code.json`:

| Tier | Model | Effort | Roles |
|------|-------|--------|-------|
| judgment | opus | xhigh | architect, reviewer |
| worker | sonnet | high | developer, fact-checker, docs-writer, perf-investigator |
| lead | opus | high | the lead session |

Fallback: a reviewer that dies on an Opus usage limit runs once more on
Sonnet, and a Sonnet-fallback `APPROVE` ships like an Opus one. Mechanics:
`.claude/skills/tm-kickoff/SKILL.md`, "Per package". Nothing runs at max effort. Fable is never pinned in
this table; it is available only as the user's own choice for the main window.

Two variant adapter tables ship with the same host, both on the subprocess
seat adapter: every seat runs as its own headless `claude -p` subprocess, so
each seat gets its own model, endpoint, and effort pin.

| Table | Judgment + lead | Workers |
|-------|-----------------|---------|
| `claude-code-vllm.json` | self-hosted vllm, max effort | self-hosted vllm, max effort |
| `claude-code-split.json` | opus, paid endpoint (judgment xhigh, lead high) | self-hosted vllm, max effort |

`claude-code-vllm.json` puts every seat, judgment and worker alike, on a
self-hosted vllm endpoint. `claude-code-split.json` keeps the opus judgment
and lead seats on the paid Anthropic endpoint and moves the workers to vllm,
mixing providers in one table. Select a variant for the run by setting
`CLAUDE_CODE_ADAPTER_TABLE` to its bare file name in `.claude/adapters/`;
unset means the default `claude-code.json` table and the in-process Agent
tool dispatch shown above. The nothing-at-max rule above belongs to the paid
table: the self-hosted tiers lift the effort ceiling to max because
self-hosted tokens carry no marginal cost. The subprocess spawn mode and its
mechanism (`.claude/adapters/claude-code-subprocess.mjs`):
`docs/architecture/adapter-interface.md`.

#### Other providers via a profile

To run the Claude Code host against Kimi through an OpenRouter-compatible
profile, change nothing in the adapter table. The profile resolves the
`opus` and `sonnet` aliases to Kimi at the gateway, so the table keeps
saying `opus` and `sonnet`. The effort pins and the `xhigh` ceiling still
apply. The token report prices by the model string in the transcript, and
the price table has entries for both Kimi IDs. The customer-repo
exclusion holds: the model is not available through OpenRouter EU in-region
routing. Models, prices, and the Hermes side of this: "OpenRouter variant"
in `docs/architecture/hermes-adapter.md`.

## Zone 2: Hermes Agent

### Install

Two Hermes skills ship with this repo:

- **orchestrai** - runs the pipeline driver,
  `hermes-pipeline.mjs` (a developer, then a reviewer when the review gate
  says so), and reads its output back to you. Auto-discovered at
  `~/.hermes/skills/autonomous-ai-agents/orchestrai/`.
- **tm-advisor** - the batch advisor (refine a need, propose a batch,
  get sign-off, dispatch the pipeline). Auto-discovered at
  `~/.hermes/skills/autonomous-ai-agents/tm-advisor/`.

Both skill sources live in the repo as `SKILL.hermes.md` alongside
their Claude counterparts under `.claude/skills/`. Run
`hermes skills list` to confirm they appear. No install step is needed
on the machine where the skill files are present.

To install on another machine, publish the skill directory as a GitHub
repo and tap it:

```bash
hermes skills tap add sv-tmueller/orchestrai
hermes skills install orchestrai
```

### Use

#### orchestrai (pipeline driver)

Just ask. The skill is auto-discovered in every Hermes session, so the
model loads it when you mention the orchestrator team. No preload needed:

```bash
hermes chat -q "Run the orchestrator team on issue #42"
```

Or interactively:

```bash
hermes
> Run the orchestrator team on issue #42
```

For scripted or automated runs where you want zero ambiguity, preload the
skill explicitly with `-s` so its full text is in context from the first
token:

```bash
hermes -s orchestrai chat -q "Run the orchestrator team on issue #42"
```

The lead session reads the skill and runs the driver from the repo you want
worked on. The skill finds the driver through `ORCHESTRAI_ROOT`, the folder that
holds `adapters/` (default `.claude`). In a repo that has no
`.claude/adapters`, set it once to the `.claude` folder of an orchestrai
checkout: `export ORCHESTRAI_ROOT=~/orchestrai/.claude`. The driver still works
on the repo in the current directory. It runs first with `DRY_RUN=true`, which prints the gate and the wave plan
and writes nothing, then, once you confirm, live. The driver spawns each seat
as a `hermes -z` subprocess with the model of its tier from the adapter table,
and the adapter loads the role prompts from `.claude/adapters/prompts/`. The
lead relays the driver's report, and for a `size:L` or `size:XL` issue the gate
stopped it asks the architect for a split proposal. Details:
`docs/architecture/hermes-adapter.md`.

#### tm-advisor (batch advisory)

Refine a raw need into a batch of work packages, get one sign-off, then
run the batch unattended through the orchestrai pipeline:

```bash
hermes -s tm-advisor chat -q "We need to clean up the test helpers and add integration tests for the adapter layer"
```

Or interactively, preload the skill and then type your need:

```bash
hermes -s tm-advisor
> We need to clean up the test helpers and add integration tests for the adapter layer
```

With no arguments, tm-advisor enters the resume path: it finds open batch
tracking issues and continues or proposes the next batch:

```bash
hermes -s tm-advisor
```

After the sign-off the advisor runs the batch through the same driver, found
the same way, so you do not need to preload orchestrai separately. The advisor
holds the sign-off gate, which stands in for the driver's dry-run confirmation;
after it, the run is unattended.

#### Skill bundles

Instead of preloading each skill individually with `-s`, you can group
them into a bundle that loads all at once with a single slash command:

```bash
hermes bundles create advisor \
  --skill tm-advisor \
  --skill orchestrai \
  --skill deep-codebase-audit \
  --skill codebase-inspection \
  --skill github-code-review \
  --skill requesting-code-review \
  --skill github-issue-to-pr \
  --skill github-issues \
  --skill github-pr-workflow \
  --description "Advisory + codebase review + GitHub workflow toolkit"
```

Then in any Hermes session:

```
/advisor
```

Loads all nine skills for that session. The bundle file lives at
`~/.hermes/skill-bundles/advisor.yaml` and is machine-local; it is not
stored in this repo. To replicate on another client, rerun the
`hermes bundles create` command above, or copy the YAML file to the
same path and run `hermes bundles reload`.

Bundles reference skill names but do not carry skill content. Skills
that ship with Hermes (tm-advisor, orchestrai, etc.) are available on
any installation; skills installed via `hermes skills install` must be
installed on each client separately. `hermes sync` (requires Nous Portal
login) can sync your installed skills across machines, but does not
sync bundle files.

### How it maps to Hermes

| Claude Code | Hermes |
|---|---|
| Agent tool dispatch | One `hermes -z` subprocess per seat (`spawn` in `hermes-adapter.mjs`) |
| Worktree isolation | One git worktree per package, made by the driver (`.worktrees/pkg-<n>`) |
| `gh pr diff`, `gh issue view` | `terminal` tool with `gh` commands |
| Frontmatter `model:` / `effort:` | Adapter table `hermes.json` tier mapping |
| `CLAUDE.md` project rules | `AGENTS.md` (auto-loaded by Hermes) |

### Model config

Two adapter tables ship for Hermes. The default is
`.claude/adapters/hermes.json` (self-hosted vLLM, provider `custom`):

| Tier | Model | Effort | Roles |
|------|-------|--------|-------|
| judgment | vllm/release/glm-5-3 | max | architect, reviewer |
| worker | vllm/release/deepseek-v41-flash | max | developer, fact-checker, docs-writer, perf-investigator |
| lead | vllm/release/glm-5-3 | max | the lead session |

Each tier falls back to `vllm/release/glm-5-2` at the same effort. Max is
allowed here because the self-hosted models carry no token-cost ceiling.

The variant is `.claude/adapters/hermes-openrouter.json`: all three tiers
run `moonshotai/kimi-k3.1-pro` through provider `openrouter` at `xhigh`,
with `moonshotai/kimi-k3` as the within-tier fallback. It is a paid
provider, so the paid-API effort policy applies (`xhigh` ceiling, `max`
forbidden). It is not for customer repos.

`HERMES_ADAPTER_TABLE` is read only by the adapter module, so it selects the
variant for the programmatic driver and for anything else that spawns seats
through `hermes-adapter.mjs`. `hermes-pipeline.mjs` has a command line. Run
it from the repo you want worked on, with issue numbers or `label:<name>`:

```bash
HERMES_ADAPTER_TABLE=hermes-openrouter.json \
  node "${ORCHESTRAI_ROOT:-.claude}/adapters/hermes-pipeline.mjs" 42 43 label:size:S
```

Run it with `DRY_RUN=true` first. A dry run reads GitHub, prints the gate and
the wave plan, writes nothing and starts no seat. Run it again without
`DRY_RUN` to do the work. Details: `docs/architecture/hermes-adapter.md`,
"Driver command line".

The orchestrai skill runs this same driver: ask it for the OpenRouter variant
and it puts `HERMES_ADAPTER_TABLE=hermes-openrouter.json` in front of its
commands. The lead session is not spawned by the adapter, so start it on Kimi
yourself: `hermes -s orchestrai chat -m moonshotai/kimi-k3.1-pro --provider
openrouter --reasoning xhigh` (without `--reasoning` it uses
`agent.reasoning_effort`, which can be `max`). The tm-advisor skill runs the
same driver, so the env var applies to it too. Start its lead session with
`hermes -s tm-advisor chat -m moonshotai/kimi-k3.1-pro --provider openrouter --reasoning xhigh`.

Prices, selection details, and the customer-repo exclusion:
`docs/architecture/hermes-adapter.md`.

To use a cheaper model for worker-tier agents, edit the `worker` entry in
the table you run. The Hermes config (`~/.hermes/config.yaml`) pins the
provider and base URL; the adapter table only declares which model ID
each tier uses.

Full docs: `docs/architecture/hermes-adapter.md`.

## Legacy Codex adapter (subscription auth)

The Codex adapter runs the same pipeline on OpenAI's Codex CLI with
ChatGPT subscription auth (Plus/Pro), no metered API keys. Verified in
`docs/research/2026-08-14-codex-subscription-auth-spike.md`. Adapter
table: `.claude/adapters/codex.json` (o3 for judgment, gpt-5.6 for
worker). Docs: `docs/architecture/codex-adapter.md`.

## License

**Copyright (c) 2026 Thomas Mueller. All rights reserved.**

This source code is published for demonstration and portfolio purposes only. No license is granted to use, copy, modify, merge, publish, distribute, sublicense, or sell any part of this software, in whole or in part, in any other project (public or private) without prior written permission from the copyright holder.

Unauthorized reuse of any portion of this code constitutes copyright infringement and will be pursued accordingly.

### Third-party material

Two skills carry their own MIT attribution because they come from
MIT-licensed sources: `.claude/skills/tm-grill-me/SKILL.md` (near-verbatim,
from `mattpocock/skills`) and `.claude/skills/tm-security-audit/` (a verbatim
copy of `skills/security-audit/` from `cloudflare/security-audit-skill` at a
pinned commit, with a short orchestrai header in its `SKILL.md`). The
attribution and each source project's full MIT license text are in
`THIRD_PARTY_NOTICES.md`. This does not change the license of the rest of the
repo above; it is a normal mixed-license pattern where MIT-licensed material
from other projects keeps its own attribution inside an otherwise
all-rights-reserved codebase.

The research on `vijaythecoder/awesome-claude-agents`
(`docs/research/2026-07-04-awesome-claude-agents-adoption.md`) and the
flat-star diagram credit to `owainlewis/youtube-tutorials`
(`docs/team-architecture.md`) use only ideas and observations from those
sources, not file copies, so no attribution is required for them beyond the
credit already given in place.
