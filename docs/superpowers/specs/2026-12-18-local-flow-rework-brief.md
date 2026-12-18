# orchestrai rework brief: local flow (v2)

Date: 2026-12-17
Author: Thomas Mueller, drafted with Claude
Status: proposal, v2. Reviewed once by a second session on 2026-12-17 against orchestrai `6479107`, claudeline-champions `149e436`, broken-sky `6d76844`, and the installed superpowers 7.1.0. Nothing built.

Changes from v1 are marked **[v2]**. Section 7 lists what the review verified, corrected, and could not verify.

## How to use this brief (instructions for the receiving session)

You are a fresh session with no memory of the conversations that produced this brief. Work in this order and do not skip ahead.

1. **Critique first, build nothing.** Read the whole brief, then the sources in section 9. The first review is done (section 7). Do not repeat it. Test the open items in 7.3 and 7.4 and look for new ones.
2. **Use the superpowers skills for every critique and review step.** Do not improvise a review process when a skill exists for it:
   - `superpowers:brainstorming` to turn a change into an approved design file.
   - `superpowers:writing-plans` for the implementation plan.
   - `superpowers:executing-plans` (the inline, "Native" method) to execute, run inside one developer sub-agent per plan (decision 8). Never `superpowers:subagent-driven-development` for this work.
   - `superpowers:requesting-code-review` for the one whole-branch review at the end.
   - `superpowers:receiving-code-review` when acting on review findings: verify each finding, do not agree performatively.
   - `superpowers:verification-before-completion` before claiming anything is done, fixed, or passing.
   - `superpowers:writing-skills` whenever a skill file is created or edited.
   - `superpowers:systematic-debugging` for any failure.
3. **Report to Thomas before any edit.** List: claims verified, claims not verified, claims found wrong, and a recommendation (proceed, change, or stop). Wait for his answer.
4. **[v2, changed] Then follow section 6.** The first run is the guard plan in orchestrai. Build nothing else in orchestrai before the game run is done.
5. **[v2] Do not use `/tm-advisor` or `/tm-kickoff` for this rework.** They create the issues, PRs and review rounds this rework removes. The rebuild runs on the local flow itself (section 5.9).

Style rules for everything you write: no em dashes; plain, direct English; short sentences; Thomas prefers decision-oriented output over open discussion.

## 1. Problem

Thomas builds private side projects alone, with Claude Code and his own plugin orchestrai (https://github.com/sv-tmueller/orchestrai). His game claudeline-champions (https://github.com/sv-tmueller/claudeline-champions, a Battlerite-style arena brawler) is far from a playable MVP after about 300 commits. He experiences:

- work that takes too long from idea to finished change,
- token consumption that is too high for what gets done,
- results that are still imperfect after all the review,
- review loops that feel endless, and a GitHub issue and PR process that is in the way.

What Thomas means by imperfect results: the team loses track and hunts things that are irrelevant to the task. It tries to deliver something perfect, and that pull toward perfection opens rabbit holes. The result then misses what was asked for, late and at high cost. The core defect is scope drift, not a lack of checking.

The rework is judged on three measures, in this order: elapsed time per finished task, tokens per finished task, and quality of the result. Whether a task is visible to a player is not a goal of this rework; Thomas decides what gets built, including bots, tooling, and infrastructure.

**[v2]** Trigger for this rework: the project https://github.com/witnesstodark/broken-sky. What transfers from it is the playtest loop: people play each build, write down what is wrong, and that list drives the next work. It is not a cost model. Its README states 12.66 billion tokens ($6,528 at API prices) for the first run and about $22,000 in total, with several agent teams working in parallel. v1 called it "built cheaply"; that was wrong.

## 2. Evidence

Sample sizes are small; treat the numbers as indications.

| Finding | Value | Source | Status |
| --- | --- | --- | --- |
| Sampled game PRs that needed at least one fix round | 6 of 6 | Batch reports #453, #431 | not re-verified |
| Cost of one batch | $56.62 list price for 4 PRs (about $14 per PR) | Batch #453 | not re-verified |
| Review versus development cost | Reviewing PR #458: $10.89. Developing #451: $4.78 | Batch #453 | not re-verified |
| `gh` calls per package on the clean path | About 15 (counted from the skill text, not measured) | `tm-kickoff/SKILL.md`, `agents/developer.md` | not re-verified |
| Agent runs per reviewed package | 2 to 6 | `docs/architecture/light-flow.md` | verified |
| **[v2]** Native plan-execute-review-fix against the kickoff pipeline | $4.46 against $6.29, 21m50s against 32m37s, quality comparable, verdict inconclusive (one pair) | orchestrai `docs/reviews/2026-09-28-ab-native-vs-kickoff.md` | verified |
| **[v2]** Test code against source code in the game | About 71,400 test lines against 32,700 source lines (TS and JS, by file name) | claudeline-champions `149e436` | measured in review |
| **[v2]** Commits | 303 in the game, 316 in orchestrai | git history | verified |

Mechanism behind the loop: Sonnet develops, Opus at xhigh effort reviews in a fresh context with no stop criterion, each fix creates new diff, and each agent start reloads the issue and repo context.

**[v2]** What the earlier A/B implies: native execution alone saved roughly a third on one pair, against a heavier pipeline than today's light flow. Expect a saving of that order, not a multiple. The larger lever is fewer reviews per unit of work.

## 3. What was read

- v1 drafting session: orchestrai at GitHub main on 2026-12-17 (`README.md`, `docs/architecture/light-flow.md`, `tm-advisor/SKILL.md`, `tm-kickoff/SKILL.md`, the agent files, `process-core.md`, the adapter table, `AGENTS.md`, `CLAUDE.md`, header comments of `.claude/guard/decide.mjs` and `rules/merge-rule.mjs`, the first part of `tm-repo-guard/SKILL.md`, `docs/operations/plan-downgrade-runbook.md`); superpowers 7.1.0 from GitHub main.
- **[v2]** Review session: in addition `.claude/guard/repo-class.mjs`, `decide.mjs` and `groups.mjs` in full, `planChanges` and `evaluate` in `repo-guard.mjs`, `tm-repo-guard/SKILL.md` in full, `team-guide.md`, `docs/reviews/ab-tests.md`, `docs/reviews/2026-09-28-ab-native-vs-kickoff.md`, the autonomous-runs design, the line-cap tests; the installed superpowers 7.1.0 skills `executing-plans`, `writing-plans`, `brainstorming` with its builder-check prompt, `requesting-code-review` with its reviewer template, `finishing-a-development-branch`; the game's `CLAUDE.md`, `docs/roadmap.md` and file tree; broken-sky `README.md`, `AGENTS.md`, `docs/HISTORY.md`; the Claude Code memory docs.

Not read: `token-usage.mjs` beyond its header, the Hermes and Codex adapters, the game's batch issues (#453, #431, #462), `docs/why-the-team.md`.

## 4. Decisions Thomas has made

1. `/tm-advisor` stays the single entry point for every new idea.
2. Inside it, brainstorming and planning follow the superpowers way.
3. The local flow is the default for his private solo repos.
4. **[v2, changed]** Almost everything that goes through the GitHub API is dropped: issues as work units, labels as progress state, draft PRs, review comments, the `orchestrai/review` status, auto merge. Branch protection on `main` stays (decision 10).
5. Design and plan live as markdown in the repo.
6. **[v2, changed]** `main` is updated at a milestone, by one PR (decision 10). A milestone is a logical group of plans with one goal (decision 15), all tried and kept by Thomas.
7. Two machines: a VPS for long uninterrupted sessions, a Mac where hardware and a local test are needed.
8. **[v2, changed]** Three roles, two model tiers, one effort. The model Thomas selects in the main window is the higher tier: the main session is the architect (brainstorm, design, plan) and the reviewer inherits it. The developer runs one tier lower. Mapping: Fable selected, Opus develops; Opus selected, Sonnet develops; in another harness (for example Astra in Codex) the next lower model there. Effort is medium for all three roles. No manual model switching, and no part of the flow ever picks a model above the one Thomas selected.
9. `AGENTS.md` holds the configuration, with a stub `CLAUDE.md` for Claude Code, to stay open for other models (for example GPT Astra in Codex).
10. **[v2]** One PR per milestone, on every repo. `main` keeps branch protection (required PR, applies to admins, no force push, no deletion). This costs one `gh` call per milestone and means GitHub itself stops an unattended session from pushing `main`. One rule for the game, orchestrai, and every later repo.
11. **[v2]** The rework is not built with `/tm-advisor` or `/tm-kickoff`. It is built with the local flow (section 5.9).
12. **[v2]** A GitHub issue is only an inbox note. No flow reads issues on its own, and no issue is a unit of work (section 5.10).
13. **[v2]** The local flow also runs on repos in the SOLVVision organization. The repo guard is not applied there and must never be. See 5.11.
14. **[v2]** CI: a repo that already has CI keeps it, and its checks stay required on the milestone PR. A repo without CI gets none at setup. The session's own check run is the test; CI is a second run on a clean machine, once per milestone.
15. **[v2]** Plans are grouped into a logical milestone. A milestone has a goal that is set before its first plan, not a pile of whatever got finished (section 5.13).

**[v2]** Note on decision 8: this keeps the existing rule in `team-guide.md` that Fable is a main-window choice and nothing switches to it on its own. The seat pins and effort lines in `team-guide.md` and the agent files do change. The tier mapping is a short table per harness.

Still open (recommendation in brackets):

- **[v2]** Guard on local-flow repos until the local profile exists (5.6): [keep the repo off the enforce list. `main` is protected by GitHub either way.]
- Are `tm-kickoff`, the GitHub part of `tm-repo-guard`, and the developer, reviewer, and architect agents removed, or kept dormant? [Remove after a few milestones on the local flow.]
- Is one tier lower the right developer level, or should the developer share the architect's model? [Run the trial as decided, one tier lower. If Thomas finds more defects than the reviewer, test same-tier next.]

Closed in v2: plan branches and the integration branch are pushed to GitHub (5.2). One git command, no API call, and it is the backup.

## 5. Proposed design

### 5.1 Core idea

Superpowers already implements almost all of the wanted flow. The rework is settings text plus one guard change. **[v2]** v1 said "a routing rule in `tm-advisor` plus settings". The advisor section is now optional and the guard change is required.

| Need | Covered by superpowers 7.1.0 (verified against the installed text) |
| --- | --- |
| Design as a local file | `brainstorming`: writes `docs/superpowers/specs/<date>-<topic>-design.md`, nothing built before approval |
| **[v2]** Builder check | One fresh sub-agent lists the open questions a builder would need answered. It runs for project-sized designs only. It does not review the approach or the scope. Thomas is the only scope check. |
| Plan as a local file | `writing-plans`: `docs/superpowers/plans/<date>-<feature>.md`, tasks with exact files, interfaces, test code, expected output |
| **[v2]** One developer does all tasks | `executing-plans` run inside one developer sub-agent for the whole plan: every task itself, test-first, no pause between tasks. Not `subagent-driven-development`, which dispatches per task. |
| **[v2]** One review, no loop | One fresh reviewer on the higher tier. Upstream has the executor do one fix pass; here the reviewer fixes its own findings (5.3), each fix proven by a failing-then-passing test, no re-review, Minor findings deferred |
| Decisions without interruptions | Rulings are written to a ledger and listed in the final message; only four things stop a run |
| Resume | Ledger at `.superpowers/sdd/<plan>/progress.md` (git-ignored) plus `git log` |
| Small tweak | `brainstorming`: a change that fits in one message is shown, approved, made; no design file, no plan |
| Feel check | `brainstorming` spike: throwaway build, no tests, no plan, no review |
| **[v2]** Finish | `executing-plans` ends in `finishing-a-development-branch`, which runs the suite, shows a three-option menu (merge locally, push and open a PR, keep the branch) and waits. The settings block presets the answer. |

### 5.2 Workflow

**[v2]** Branches: `main` is the last milestone. `next` is the integration branch and holds every finished plan since. Each plan runs on its own branch cut from `next`.

1. Thomas starts with an idea. On a repo with no settings block, a short setup runs first (5.4).
2. The main session (architect) brainstorms and writes the design file. For a project-sized design, one sub-agent lists open questions once.
3. Thomas approves the design. This is approval one.
4. The main session writes the plan, with the execution method preset to Native. The plan records its start commit on `next` as `Review base:`.
5. Thomas confirms the plan. This is approval two. Nothing else asks him until the report.
6. The main session cuts the plan branch from `next` and dispatches one developer sub-agent, one tier lower, with the plan file. The developer executes all tasks: test-first, commit per task, push the plan branch after each task. It writes rulings to the ledger and returns a report.
7. One reviewer sub-agent on the architect's model reviews the plan's own range (`Review base` to `HEAD`) and fixes what passes the gate itself, in one pass. If the direction of the build is wrong, it fixes nothing and reports. No re-review.
8. Before the ledger is deleted, the session appends an `## Outcome` section to the plan file (rulings, deferred minors, what was not verified) and commits it.
9. Finish is preset: keep the plan branch, push it, no PR, no menu.
10. The session reports rulings, deferred minors, and the token table.
11. Thomas tries the build (on the Mac where hardware is needed). Notes go into `docs/feedback.md`.
12. If he keeps the plan, the plan branch is merged into `next` and `next` is pushed. If not, the branch is left or deleted.
13. Milestone: one PR from `next` to `main`, opened and merged by Thomas or on his word (decision 10).

Per plan this is the main session plus two sub-agent runs (developer, reviewer), a third for the builder check on large designs, two approvals, and no `gh` call during the run. Per milestone it is one `gh` call.

### 5.3 Settings block (in the consumer repo's `AGENTS.md`)

```
Flow: local
Integration branch: next

Local flow rules:
- Execute plans with superpowers:executing-plans, never subagent-driven-development.
- Cut each plan branch from the integration branch. Write its start commit into the plan as "Review base:".
- Models: the session's model is the higher tier. Dispatch the builder check and the reviewer on it. Dispatch the developer one tier lower (Fable to Opus, Opus to Sonnet). Never dispatch anything on a model above the session's.
- Effort: medium for the session and every sub-agent.
- The developer sub-agent executes the whole plan with superpowers:executing-plans. One developer run per plan, never one per task. More than one developer only for "Parallel groups" that Thomas confirmed in the plan: at most three, disjoint files, one worktree each, merged by the reviewer.
- The reviewer may edit. It fixes findings that pass the gate below itself, each with a failing-then-passing test, commits them, and runs the check suite once at the end. It does not refactor, rename, or restyle.
- Wrong direction: if the build does not do what "Done means" asks, or a fix would mean rewriting a task, the reviewer fixes nothing, reports, and stops. Thomas decides.
- The reviewer's report lists every fix with its test, and everything it left alone.
- The final review covers Review base..HEAD only.
- Push the plan branch to origin after each completed task. It is not a shared branch.
- At finish: keep the plan branch and push it. No PR. Do not show the finish menu.
- Before deleting the ledger: append "## Outcome" to the plan file (rulings, deferred minors, not verified) and commit it.
- Never push or merge to main or to the integration branch. Thomas merges kept plans into the integration branch. main changes only by the milestone PR.
- GitHub issues are an inbox, not work. Read them only when Thomas says so, then copy each open one to docs/later.md as one line and close it.
- Notes from trying the build live in docs/feedback.md; read it before proposing work.
- docs/milestone.md names the current milestone, its "Done means", and its plans. Read it before proposing work; say whether a new idea belongs to it, to docs/later.md, or to the next milestone.

Scope rules:
- Every design states "Done means" (a short checklist) and "Not now" (what is left out on purpose).
- Build to "Done means" and stop. Do not improve beyond it.
- Anything noticed on the way that "Done means" does not need goes to docs/later.md as one line and is not worked on in this plan.
- Tests: write the tests "Done means" needs. No tests for cases outside it.
- Review Focus in a plan: at most two lines, only for crashes or lost data.
- In the final review, only findings that break "Done means", crash, or lose data enter the fix pass. Everything else goes to docs/later.md. Do not re-grade other findings upward.
- A ruling may narrow the work or keep it the same size. A ruling that would widen it is a stop: report and ask.
- If the same check fails after two fix attempts, stop and report instead of digging.
```

The scope rules are proposals. The limits in them (two lines, two attempts) are starting values for Thomas to set.

**[v2]** What is new in these rules and what is not. "Done means" and "Not now" already exist as "Acceptance criteria" and "Non-goals" in today's issue template, and as goals and non-goals in `brainstorming`. Scope was stated before and drift happened anyway. The new part is the gate on the fix pass, the limit on rulings, and the limit on tests.

**[v2]** Three of these rules contradict skill text: the fix-pass gate (the skill says to re-grade findings by effect), the finish preset (the skill says to show the menu and wait), and push per task. Superpowers says user instructions win. The Claude Code docs say instruction files are context, not enforced configuration. Whether a session follows them is the first thing the trial checks (section 6).

**[v2]** `docs/later.md` and `docs/feedback.md` are append-only files touched by every plan. With plans cut from `next` one after another they do not conflict. Do not run two plans in parallel on the same repo.

**[v2]** Stub `CLAUDE.md`: contains `@AGENTS.md` and nothing else on a local-flow repo. Claude Code reads `AGENTS.md` natively since 2.1.277 only when no `CLAUDE.md` exists above the working directory, and it does expand `@path` imports inside it. v1 said `AGENTS.md` has no import syntax; for Claude Code that is wrong. The stub is still kept because some sessions cannot load `AGENTS.md` directly.

**[v2]** Process text. `process-core.md` and `team-guide.md` are loaded through the config-dir `CLAUDE.md` for every repo. They say issue first, merge via PR, pick up work with `gh issue list`, and ask when in doubt. A local-flow session would load about 270 lines that contradict the block above. One exception line is not enough. Options: a separate Claude Code profile for local-flow repos that does not import them, or a short local variant of both files. Decide after the trial; for the trial, note every case where the old text won.

**[v2]** These role rules contradict skill text in three places. `executing-plans` tells the session to dispatch the final review on the most capable available model and to name it; on an Opus session that could pick Fable, which on a Pro plan bills as extra usage. Its reviewer template is read-only, and it has the executor do the fix pass. And the skill is written for the main session, not for a sub-agent. All three go into the precedence check in the trial.

**[v2]** Consequences. The main session's context stays small because the code work happens in the developer. The developer cannot ask Thomas anything mid-run; it rules, records, and reports. The reviewer checks its own fixes: the test per fix and the final check run are the only proof, and nobody reviews them. That is the accepted trade for having no second round.

**[v2]** Effort: the old flow pinned the reviewer at xhigh and the developer at high. The xhigh reviewer with no stop criterion is part of the loop mechanism in section 2. Medium everywhere is Thomas's setting; `team-guide.md` (session default high, seat pins) changes with it.

### 5.4 New repo setup

1. Create the private repo and its remote.
2. Write `AGENTS.md` with the settings block and the check commands, plus the stub `CLAUDE.md`.
3. Create and push the `next` branch.
4. **[v2]** Set branch protection on `main`: required PR, applies to admins, no force push, no deletion. One-time call.
5. **[v2]** Do not add the repo to the guard's enforce list until the local profile exists (5.6).

No labels, no auto merge, no PR per change, no CI setup (decision 14).

### 5.5 Changes in orchestrai

**[v2]** Ordered as plans for section 5.9. Only plan 1 is certain.

| Plan | File | Change |
| --- | --- | --- |
| 1 | `.claude/guard/repo-class.mjs`, `.claude/skills/tm-repo-guard/repo-guard.mjs`, their tests | A local profile: a repo marked local in the enforce list counts as set up with branch protection on `main` but without auto merge, squash-merge setting, or flow labels. CI follows decision 14: where a CI workflow exists its checks must be required; where none exists the guard does not add one. Today `apply` adds CI to any repo that has tests but no CI and makes it a required check; the local profile switches that step off. The mark lives in the enforce list outside the repo, never in a file the agent can edit. The rule groups (no push to `main`, no force push, no visibility change, no delete or transfer) apply to it. `/tm-repo-guard apply` gets the same profile so it sets protection only. |
| 2 | `NEW-PROJECT-SETUP.md`, `README.md` | The local flow as the default for solo repos, the settings block, the `next` branch, the diagram (5.7) |
| 2 | `.claude/process-core.md`, `.claude/team-guide.md` | Whatever the process-text decision in 5.3 needs. `team-guide.md` is at 188 of 200 capped lines; added lines are paid for by a named deletion. |
| 2 | Agent files that say "CLAUDE.md" (7 lines in 3 files) | Say `AGENTS.md` |
| 3, optional | `.claude/skills/tm-advisor/SKILL.md` | A "Local flow" route, only if the trial shows plain superpowers is not enough. The file is at 189 of 200 capped lines; the section is paid for by deleting named rules. |
| later | `tm-kickoff`, developer, reviewer, architect | No change now; candidates for removal |

Tests that pin the old flow's text and will need attention on removal: `light-flow-text`, `role-contract-sync`, `severity-floor`, `hermes-kickoff-skill-text`, `hermes-prompts`, `hermes-pipeline`, `repo-guard-skill-text`, `ci-template-policy`.

### 5.6 The guard

**[v2]** Corrected against the code.

- `/tm-repo-guard apply` sets branch protection (required PR, applies to admins, no force push, no deletion), required checks, auto merge, squash merge, the six flow labels, and CI. On a local-flow repo only the branch protection part is wanted (decision 10); until plan 1 exists, set it by hand.
- The command guard in `.claude/guard/` is a decision function with tests. No hook calls it. Today it denies nothing.
- Its "set up" state means `/tm-repo-guard` has nothing left to change. A local-flow repo has protection but no auto merge or labels, and a new one has tests without CI, so it is "not set up". For an enforced repo that is not set up, the guard denies every write in unattended modes. So a local-flow repo on the enforce list is fully blocked the day the hook is wired.
- Guard set-up and the local flow exclude each other until plan 1 in 5.5 exists. With decision 10 the gap is smaller than in v1: protection matches, only the extras differ.
- Consequence for now: `main` is protected by GitHub's branch protection, not by the guard. An unattended session cannot push or force-push `main`. Plan branches and `next` are not protected; a bad push there is recoverable from the second machine.
- Once wired, the guard looks up the repo class with `gh api` once per session. That is a read call and the one exception to "no `gh` call during the run".

### 5.7 README diagram

```mermaid
graph TD
    H["You<br/>idea, two approvals, trying the build"] --> L
    L["Main session: architect<br/>model: your selection, effort medium<br/>skills: brainstorming, writing-plans"]
    L -->|"1 open questions, project-sized designs only"| B["builder check<br/>same model, effort medium<br/>prompt from brainstorming"]
    B -.->|"questions"| L
    L -->|"2 whole plan, once"| D["developer<br/>one tier lower, effort medium<br/>skill: executing-plans, test-first"]
    D -.->|"report, rulings"| L
    L -->|"3 final review, once per plan, Review base..HEAD"| R["reviewer<br/>same model as architect, effort medium<br/>skill: requesting-code-review<br/>fixes its own findings, one pass"]
    R -.->|"fixes committed, report"| L
    D -->|"push plan branch after each task"| G[("GitHub<br/>plan branches, next, main")]
    H -->|"4 kept plan: merge into next, push"| G
    H -->|"5 milestone: one PR, next into main"| G
```

### 5.8 Two machines

- A plan runs on one machine from its first task to its final review. Normally the VPS.
- The Mac pulls the plan branch, runs the build, and commits `docs/feedback.md` and small tweaks.
- Never edit the same branch on both machines at once.
- The ledger is git-ignored and does not travel. The `## Outcome` section in the plan file is what survives (5.2 step 8).

### 5.9 [v2] Rebuild loop for orchestrai

The rebuild uses the flow it introduces. It is the second test of that flow.

1. Brief v2 (this file) is accepted.
2. Run 1 is the guard plan in orchestrai (section 6). It is both the first piece of the rebuild and the first test of the flow.
3. Run 2 is a feature in the game.
4. Decide from both runs which further plans in 5.5 are built. Each goes through the workflow in 5.2 on orchestrai's own `next` branch, and Thomas tries the result on a real game task.
5. Milestone: one PR from `next` to `main` in orchestrai (decision 10), the same rule as on every repo.
6. `tm-kickoff` and the three agents are removed only after a few milestones.

orchestrai's own process text says every unit of work is a GitHub issue first. For this rework Thomas overrides that: the unit is a plan file.

### 5.10 [v2] Issues as inbox

- Thomas may still enter an idea as a GitHub issue, for example from his phone. It is a note, nothing more.
- One-time move: export the open issues of a repo into `docs/later.md`, one line each, and close them. One `gh issue list` call.
- After that, a session pulls open issues into `docs/later.md` only when Thomas says so. One call per pull.
- A small change from the backlog takes the small-change path in `brainstorming`: shown, approved, made, committed. No design file, no plan, no review.
- Related notes are grouped into one normal plan. Unrelated ones are done one by one.
- Open risk: many playtest notes at once have no fixed process. The trial shows whether grouping by hand is enough.

### 5.11 [v2] Organization repos

- The flow is the same: settings block in `AGENTS.md`, brainstorm, plan, inline execution, one final review.
- The guard needs no change for this. `decide.mjs` already allows every call on a repo owned by an organization ("Organization repos are never touched by the guard"), and `/tm-repo-guard apply` is not run there. Do not add an org repo to the enforce list.
- Branch protection, required reviews, labels and CI on an org repo belong to the organization. Setup step 4 in 5.4 is skipped. The session never changes repo settings there.
- `main` changes the way the org repo already requires. If that is a PR with a review, the milestone PR goes through that review.
- Plan branches and `next` are pushed to a remote that colleagues can see. Use a name prefix that marks them as Thomas's, and check that `next` is not already taken in that repo.
- Section 5.10 does not apply. Issues in an org repo belong to the team. Never export and close them.
- The work profile needs superpowers installed, and the settings block must not rely on the personal config-dir `CLAUDE.md`.

### 5.12 [v2] Parallel developers (off until the trial is done)

Default is one developer per plan. More than one is the exception.

- **When it makes sense:** the plan is large enough that one developer would run on a compacted context, and it splits into groups that touch disjoint files and do not depend on each other. Each extra developer pays its own startup cost (repo rules, plan, check runs), so small plans stay with one.
- **Who decides:** the architect proposes the split in the plan as `Parallel groups`, each with its files. Thomas sees it at plan confirmation. Nothing fans out without that approval.
- **Limit:** at most three groups.
- **Isolation:** each group gets its own developer sub-agent in its own git worktree, on a branch cut from the plan branch. Same tier and effort as a single developer.
- **Merge and review:** one reviewer. It merges the group branches into the plan branch, then reviews the whole plan range and fixes gated findings as in 5.3. A simple conflict it resolves. A conflict that needs a task rewritten is a stop and a report.
- **Shared files:** `docs/later.md` and the plan's `## Outcome` section are written by the main session from the developers' reports, never by the developers.
- **Not in the trial.** The trial runs with one developer so that one variable changes at a time.

### 5.13 [v2] Milestones

- A milestone is a logical unit: one goal Thomas can try as a whole, for example "online 2v2 match from menu to result screen". Plans are the steps toward it.
- One file, `docs/milestone.md`, holds the current milestone: its name, a "Done means" checklist for the milestone, and the list of plans with a state each (planned, running, kept, dropped). Nothing else. No estimates, no labels, no history; git has the history.
- The architect writes or updates it during brainstorming, with Thomas. A new idea is either a plan in the current milestone, a line in `docs/later.md`, or the start of the next milestone. The architect says which and Thomas confirms.
- Plans in a milestone run one after another on `next` (5.2). A plan that does not serve the milestone's "Done means" does not belong in it.
- The milestone is done when its "Done means" is met and Thomas has tried the whole. Then one PR takes `next` into `main`, and `docs/milestone.md` is rewritten for the next one.
- Small changes from the backlog (5.10) may ride along in a milestone. They do not need to fit its goal.
- Guard against rebuilding a task system: if `docs/milestone.md` grows past one screen, it is doing too much.

## 6. Rollout

**[v2, changed]** v1 ran a zero-code trial in the game first. Most of what that trial was meant to decide is now decided (section 4), and the guard plan is needed either way. So the first run of the new flow is the guard plan in orchestrai, and the second is a game feature. Where this brief says "the trial", it means these two runs.

1. **Setup in orchestrai, by hand or as the session's first step.** Commit this brief to `docs/superpowers/specs/`. Create and push `next`. Add the settings block (5.3) to `AGENTS.md`. Write `docs/milestone.md` for the milestone "Local flow", with plan 1 from 5.5 as its first plan. Set the session to medium effort.
2. **Run 1: the guard plan in orchestrai** (5.5 plan 1), through the workflow in 5.2 with one developer. It is real code with tests and it is small.
3. **Precedence check during run 1.** Record whether the session: dispatched developer and reviewer on the right tiers at medium effort, ran `executing-plans` inside the developer without trouble, pushed per task without asking, skipped the finish menu, had the reviewer fix only gated findings, wrote the `## Outcome` section, and where the old process text won over the settings block. A rule that was not followed is fixed in the settings block before run 2.
4. **Run 2: one feature in the game.** Add the settings block to claudeline-champions, create `next`, write `docs/milestone.md`. The repo's existing branch protection and CI stay. Do the one-time issue export (5.10) first if wanted.
5. **Measure both runs** with `token-usage.mjs` (it works on any session id). Run 1 against the 2026-09-28 A/B in orchestrai, run 2 against batch #453:
   - Time: elapsed time from the second approval to the report, and how often the session stopped to ask.
   - Tokens: list price per finished plan, and the number of sub-agent runs.
   - Quality: findings in the final review, and the defects Thomas finds himself when he tries the result. The second number is the one that counts.
   - Test volume: test lines added against source lines added.
6. **Decide** on the rest of 5.5: plan 2 (setup doc, process text, model and effort lines), the optional advisor routing, and parallel developers (5.12).
7. **Hold the line:** no second orchestrai plan before run 2 in the game is done. Two runs are still thin evidence; treat the numbers as direction, not proof.

## 7. Review record

### 7.1 Verified

- Installed superpowers is 7.1.0. Every row in 5.1 matches its text.
- Agent runs per package (2 to 6), commit counts (303 and 316), the Fable billing note, `token-usage.mjs` working per session, the guard's rule list (push to `main`, force push, visibility, delete, transfer, protection edits) as code.
- Claude Code reads `AGENTS.md` natively from 2.1.277, only when no `CLAUDE.md` exists above the working directory.
- The orchestrai plugin synced to Thomas's Claude account was still 2.0.1 at review time, with skills the repo no longer has. Check each machine with `/plugin` before the trial.

### 7.2 Corrected in v2

1. Guard: not wired, and its set-up state excludes the local flow (5.6). v1 section 5.4 step 3 would have blocked every write.
2. broken-sky was not built cheaply (section 1).
3. A native run has been measured before (section 2).
4. "Single sign-off" was two approvals plus an unmentioned finish menu (5.2).
5. The builder check is not a design review (5.1).
6. The advisor section and the team-guide line hit line caps with a pay-by-deletion rule (5.5).
7. `AGENTS.md` imports work in Claude Code (5.3).
8. Decision 8 in v1 reversed a written model policy. Thomas replaced it: the main window's model is the higher tier for architect and reviewer, the developer runs one tier lower, effort medium (section 4).
9. Decisions 4 and 6 changed after the review: branch protection stays and a milestone is one PR on every repo (decision 10). Issues are an inbox only (decision 12).

### 7.3 Risks added in v2, untested

1. Branch topology: solved on paper with `next` and a recorded review base (5.2). Untested.
2. Old process text stays loaded and contradicts the settings block (5.3).
3. The fix-pass gate contradicts the skill's re-grade rule (5.3).
4. Test volume: test-first on every step stays mandatory. The game's own standing rules (balance block, determinism lint, e2e screenshots) move into `AGENTS.md` unchanged and keep producing work outside "Done means". Trimming them is game-repo work, not orchestrai work.
5. Rulings and deferred minors: upstream keeps them in the PR description. With no PR, only the `## Outcome` rule keeps them.

### 7.4 Still open from the v1 self-critique

- This may be more process work on a project that suffers from process work. A defensible outcome is that orchestrai shrinks to a settings block, the guard, and the token report.
- "Cheaper" is a hypothesis with one supporting pair. A long Opus session re-reads its growing context on every tool call.
- Plans are heavy and test-first is mandatory. For game feel, visuals, and tuning this is a poor fit. Ten playtest notes at once have no clear home; there is a risk of rebuilding a task system around `docs/feedback.md`.
- The reviewer fixes its own findings and nobody checks those fixes (5.3).
- One fix pass, no re-review. Acceptable before MVP, not for release work.
- Dependence on superpowers upstream. Re-verify after each update.
- Long plans degrade on a compacted context. A size limit per plan is not defined.
- Portability to Codex was read, not tested.

### 7.5 Not verified

- The section 2 numbers from batch issues #453, #431 and #462. The review session had no GitHub API access to the game repo.
- The `gh` call count per package.
- Whether a session follows `AGENTS.md` over skill text. Only the trial shows it.

## 8. Questions the receiving session should answer

Answered by the review:

1. Advisor section worth building? Not now. Plain superpowers plus the settings block runs the trial.
3. How does the guard define "set up", and is the hook wired? See 5.6.
6. Where do rulings and deferred minors survive? In the plan file's `## Outcome` section.
7. Which tests pin the old text? See 5.5.

Still open:

2. Do the scope rules stop rabbit holes, or only move them into rulings or an ever-growing `docs/later.md`?
4. Does a session honour push per task and the finish preset without stopping?
5. What is a sensible upper size for one plan so that execution does not run on a compacted context? The same number is the threshold for parallel groups (5.12).
8. **[v2]** How is the local mark stored in the enforce list so that an agent cannot set it?
9. **[v2]** Which of the game's standing rules can be dropped or made manual for MVP work?

## 9. Sources to read

- orchestrai: `docs/architecture/light-flow.md`, `.claude/skills/tm-advisor/SKILL.md`, `.claude/skills/tm-kickoff/SKILL.md`, `.claude/agents/`, `.claude/guard/`, `.claude/skills/tm-repo-guard/`, `.claude/process-core.md`, `.claude/team-guide.md`, `AGENTS.md`, `CLAUDE.md`, `docs/operations/plan-downgrade-runbook.md`, `docs/why-the-team.md`, **[v2]** `docs/reviews/ab-tests.md`, `docs/reviews/2026-09-28-ab-native-vs-kickoff.md`, `docs/reviews/2026-09-23-lead-model-comparison.md`, `docs/superpowers/specs/2026-11-10-autonomous-runs-design.md`
- superpowers (installed copy first): `skills/brainstorming`, `skills/writing-plans`, `skills/executing-plans`, `skills/subagent-driven-development`, `skills/requesting-code-review`, `skills/finishing-a-development-branch`, `skills/using-superpowers`
- claudeline-champions: batch issues #453, #431, #462, `CLAUDE.md`, `docs/roadmap.md`, the current README
- broken-sky: `README.md`, `docs/HISTORY.md`
- Claude Code memory docs on `AGENTS.md` handling: https://code.claude.com/docs/en/memory
