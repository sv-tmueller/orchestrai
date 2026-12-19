# Documentation and release checks implementation plan

**Goal** Make the five local skills the only advertised workflow and give
Thomas evidence for a single release decision.

Review base: fb6d9c6447b1f6fabb13131d95f7011be69b7e49

**Spec** [Retirement design, stage 5 and rollout](../specs/2026-12-19-retire-legacy-design.md).
Read AGENTS.md and the four previous Outcomes before executing.

**Execution** After separate confirmation, one general-purpose developer
uses superpowers:executing-plans, Native, on `plan/docs-release-checks`.
Three sequential tasks. No parallel groups.

**Architecture** AGENTS.md owns project rules. Claude imports it through
CLAUDE.md. The existing marketplace points to the same plugin directory
for both hosts. Use Node built-ins for repository tests and disposable
local Git repositories for host trials.

## Global constraints

- Test names below are relative to `.claude/workflows/__tests__/`.
- Keep dated decisions, reports and plans intact. No new dependencies.
- No changes to consumer repositories, installed user plugins, credentials,
  GitHub settings, issues, next or main. No PR or publication in this plan.
- Keep private names, patches, transcripts and host logs out of committed
  evidence. Give Thomas a separate private handoff outside the plan ledger.
- Record a blocked or skipped trial as unverified. Never count a filesystem
  listing as proof of a working host session.

## Done means

- [ ] Active instructions and both manifests describe local work. No active
  path depends on the deleted guides or dispatch. The advisor cap and
  payment rule remain. Only the audit's orchestrai header changes upstream
  packaging text. Vendored bytes and notices stay intact.
- [ ] The suite passes. Record fresh and upgrade results for each host,
  advisor scenarios and any blocked checks against an identified candidate.
  Release requires all four installation checks to pass.
- [ ] Thomas receives exact consumer corrections separately. Record the
  exceptions, manual route and remaining release decisions.

## Review focus

Check that upgrade trials cannot overwrite real host settings or projects.
Check that retained skill instructions resolve after both guides are removed.

## Per-task checks

For Tasks 1 and 2 run the named tests before editing their targets, verify
the intended failures and repeat after the change. For Task 3 compare the
released baseline to the candidate. Run `git diff --check` and `npm test`
before each commit. Stage only scoped files, inspect the staged diff and
run `git diff --cached --check`. Use the suggested subject and explain why
in the body. Push each task with `git push origin plan/docs-release-checks`.
Record results in the ledger. Stop after two failed fixes for the same check.

### Task 1. Consolidate project rules and archive dispatch guidance

- [ ] Extend `orientation-files-text.test.mjs` to check the two old guides
  are absent, CLAUDE.md still imports only AGENTS.md and the cap payment
  rule now names the advisor alone. Keep the existing approval and release
  assertions. Expect Dispatch removal (kept) and Docs and release checks
  (running). In `light-flow-text.test.mjs` retain the entire local advisor
  suite including its less-than-200-line check. Replace obsolete guide and
  dispatch requirements with checks for an explicit historical notice on
  the reference files below. Preserve the three role document assertions
  in `role-contracts-text.test.mjs` if the body is unchanged.
- [ ] In `tm-security-audit.test.mjs` assert the marked orchestrai header
  has no team-guide link or retired role list. Keep the upstream integrity,
  invocation and model tests. Run
  `node --test .claude/workflows/__tests__/{orientation-files-text,light-flow-text,role-contracts-text,tm-security-audit}.test.mjs`.
  Expect old guides, current-stage wording and stale header references.
- [ ] Compare `.claude/process-core.md` and `.claude/team-guide.md` against
  AGENTS.md. Carry forward only applicable project rules missing there,
  including the reason for non-obvious comments. Preserve test-first work,
  CI cost limits, privacy, hooks, conventional commits and owner gates.
  Keep the payment wording and remove the two retired cap targets. Delete
  the two guides. Do not copy issue sizing, role contracts or dispatch rules.
- [ ] In `.claude/skills/tm-security-audit/SKILL.md` remove obsolete role
  and guide references and stale issue-process wording only between the
  header markers. Keep model, effort, fallback and explicit invocation.
  Compare prefix and suffix with the review base byte for byte.
- [ ] Update `docs/architecture/operating-model.md` for personal use,
  repository-owned rules, the five skills, host entry points and owner
  release decisions. Mark the following references historical at the top
  and link to the current model. Preserve their original bodies.

  ```text
  docs/architecture/{adapter-interface,codex-adapter,hermes-adapter,light-flow,role-contracts}.md
  docs/{team-architecture,team-guide-rationale,why-the-team}.md
  docs/operations/{plan-downgrade-runbook,plugin-off-session-runbook}.md
  ```

  Keep the dated map untouched. Put current operational guidance in the
  setup and README in Task 2. Guard decisions are advisory. The historical
  blocking-hook runbook does not describe the shipped plugin.
- [ ] Update `docs/milestone.md` to match the tested states and link this
  plan. Repeat checks and commit `docs: consolidate local project rules`.

### Task 2. Align marketplace, installation and setup

- [ ] In `orientation-files-text.test.mjs` parse both manifests. Require
  the existing identity, source, rename and local descriptions. Check both
  host entry points, the five skills, manual route, guard limits and absence
  of active legacy instructions in README and setup. Keep installation,
  project rule preservation and merge commit checks. For example,

  ```js
  assert.equal(market.name, 'orchestrai')
  assert.equal(market.renames['sv-tmueller'], 'orchestrai')
  assert.deepEqual(market.plugins.map(p => [p.name, p.source]),
    [['orchestrai', './.claude']])
  assert.equal(plugin.name, 'orchestrai')
  ```

- [ ] Run `node --test .claude/workflows/__tests__/orientation-files-text.test.mjs`.
  Expect the role-agent descriptions and setup opt-in to fail.
- [ ] Update descriptions in `.claude-plugin/marketplace.json` and
  `.claude/.claude-plugin/plugin.json`. Keep existing metadata and paths.
  In `README.md` retain both install command pairs and document explicit
  Claude /orchestrai:tm-advisor and Codex orchestrai:tm-advisor entry.
  Explain blank, idea, resume, approvals, trial, keep and one checked
  milestone PR with a merge commit. List the five skills. Explain how to
  invoke `.claude/tools/token-usage.mjs` manually with an explicit session.
  Remove obsolete orientation and dispatch sections. Resolve only the
  matching README item in `docs/later.md`. Leave the lock item untouched.
- [ ] In `NEW-PROJECT-SETUP.md` preserve project rules, CLAUDE.md import,
  next and milestone setup. Replace legacy opt-in with manual AGENTS.md
  guidance when current instructions prohibit advisor. Explain explicit
  inbox selection, verified remote next and separate closure confirmation.
  Document Check, plain Apply and --local, owner confirmation, machine marks,
  trusted full migration, shared admin access, organization exclusions and
  unavailable private protection. Never recommend changing visibility.
- [ ] Check active Markdown links and scan active files for references to
  deleted guides, kickoff, adapters and old commands. Distinguish prohibitions
  from instructions. Repeat checks and commit
  `docs: publish local workflow guidance for both hosts`.

### Task 3. Verify the candidate and prepare the private handoff

- [ ] Record the Task 2 SHA, Git tree of .claude, marketplace blob, current
  origin/main SHA and both CLI versions. Use separate temporary homes and
  config directories for each host and trial. Set HOME, CLAUDE_CONFIG_DIR,
  CODEX_HOME and XDG paths before launching. Use disposable Git copies of
  main and the candidate. Check CLI help for local marketplace commands.
  Do not point trials at a real installed marketplace, copy credentials,
  or change the user's login. Keep external effects inside the sandbox.
- [ ] Run four trials. On each host install from the candidate into a clean
  profile. In a separate profile install main, confirm the old components
  are present, advance the same local marketplace to the candidate, then
  update through the host's supported mechanism. Restart before inspecting
  discovery. Never simulate an upgrade by deleting the cache. Record the
  actual commands, installed revision, names, duplicates and obsolete roles.
  Require exactly the five skills from this plugin and no old agents or
  kickoff. Check the installed usage tool with saved fixtures only.
- [ ] Recheck current next tips and applicable AGENTS.md, CLAUDE.md and
  local overrides for the eight consumers named in the design. Compare
  main separately. Prepare private, per-repo diffs against recorded SHAs
  to remove obsolete invitations and allow the local advisor in the game.
  Inspect project-specific references too. Preserve project checks and
  restrictions. Verify with `git apply --check` in disposable copies.
  Leave originals unchanged. Show exact diffs and exceptions to Thomas
  separately. Do not commit the patches here.
- [ ] In disposable local remotes test the game with the corrected rules.
  Verify the original prohibition is respected without invoking advisor.
  On both hosts try blank and idea starts, interrupted work, pending plan
  approval, reviewed trial and released milestone. Include dirty checkout
  and ambiguous resume. Match the design's next question and branch for
  each case. Check status and refs before and after. No GitHub issue
  activity or unapproved execution. Report authentication or tool limits
  separately from installation results.
- [ ] Record the four installation results, scenario outcomes, aggregate
  consumer exceptions and outstanding gates in this plan under Trial results.
  Separate observed behavior from static checks. Repeat the full checks.
  Commit `docs: record local plugin release checks`. Stop after the ledger
  entry. If a trial fails, report it before recommending release.

## Trial results

### Candidate

- Task 2 commit `3be262b56cdadd0f35b087a3634be82533784499`
- Plugin tree `61659e5ca15495caf7def6d247226e61f7a752d2`
- Marketplace blob `dcda1c35b31313c8797479f659cb7b485859f585`
- Released baseline, verified against remote main,
  `9a67cc5766e8b201f436b5898880dc7f78d530d3`
- Claude Code `2.1.352` and Codex CLI `0.179.0`

### Installation and discovery

Each trial used an isolated home, host config directories and a disposable
local marketplace. The upgrade profiles started from released main. The
local marketplace then moved to the exact candidate commit.

| Trial | Commands and observation | Result |
| --- | --- | --- |
| Claude fresh | `claude plugin marketplace add <local-path>`, `claude plugin install orchestrai@orchestrai`, then `claude plugin list --json`, `claude plugin details orchestrai@orchestrai` and a new `claude --print --verbose --output-format stream-json` process. Installed version `3be262b56cda`. | Pass. Startup lists five unique OrchestrAI skills. Plugin inventory and startup show zero retired agents. |
| Claude upgrade | Same initial install on main. The released plugin at `9a67cc5766e8` listed six skills including kickoff and six retired agents. After switching the local marketplace to the candidate, ran `claude plugin marketplace update orchestrai` and `claude plugin update orchestrai@orchestrai`, then restarted discovery. | Pass. Installed version `3be262b56cda`. Five unique skills, zero retired agents and no kickoff in startup. |
| Codex fresh | `codex plugin marketplace add <local-path>`, `codex plugin add orchestrai@orchestrai`, `codex plugin list --marketplace orchestrai --json` and a new `codex app-server` process. | Pass. `skills/list` with `forceReload` lists five unique OrchestrAI skills. Installed version label is `local`. |
| Codex upgrade | `codex plugin marketplace add <trial-git-url> --ref main --json` and `codex plugin add orchestrai@orchestrai` on main. An isolated Git URL rewrite routed the trial URL to the local bare repo. `skills/list` discovered kickoff in the baseline. A separate baseline install confirmed the six retired role files. After advancing the repository ref, ran `codex plugin marketplace upgrade orchestrai --json` and started a new app server. | Pass. The snapshot reports the exact candidate commit. `skills/list` returns the five skills and no kickoff. Installed version label is `local`. |

The five names in discovery were `tm-advisor`, `tm-grill-me`, `tm-inbox`,
`tm-repo-guard` and `tm-security-audit`. Each appeared once under
`orchestrai`. All four installed payload trees matched the candidate plugin
tree exactly. The Codex payloads had zero retired role files. Claude
startup reported only host agents. As a separate directory-source check,
Codex rejected `marketplace upgrade` for a directory marketplace and
`plugin add` refreshed that installation in place. The Git-backed result
above used the upgrade command.

The installed `tools/token-usage.mjs` read the saved `sess1` fixture in all
four profiles using the shipped prices and printed the expected total.
The full repository suite passed 2,919 tests.

### Advisor scenarios

Prepared nine game checkouts and disposable local remotes. The prohibition
case retained the original rules and asked for the manual route without an
advisor invocation. The other cases used the corrected rules. Claude
initialized each trial, then returned `Not logged in` before answering.
Codex reported no login in each trial checkout. One separate
`codex exec --sandbox read-only --ephemeral` blank-start prompt started a
turn, then timed out after connection refusal from the loopback-only model
endpoint. The remaining Codex prompts were skipped. Model responses,
including respect for the original prohibition and the next decisions
below, remain unverified.

| Case | Starting branch | Expected decision |
| --- | --- | --- |
| Original prohibition | next | Follow AGENTS.md manually. |
| Blank start | main | Switch cleanly to next and ask what outcome Thomas wants to try. |
| Idea start | next | Agree whether the idea belongs in the current milestone, later or the next milestone. |
| Interrupted work | next | Locate the original plan worktree and ledger before resuming. |
| Pending plan approval | plan branch | Stay there and ask for plan approval before execution. |
| Reviewed build | plan branch | Stay there and ask for trial and keep decisions. |
| Released milestone | next | Recognize the release by ancestry and ask for the next goal. |
| Dirty checkout | next | Report the changes and stop on the current checkout. |
| Ambiguous resume | next | Ask which of the two plans to resume. |

The branch, status, worktrees, refs and local remote refs matched before
and after startup or auth checks for every case. No GitHub issue operations
or plan execution occurred. The static advisor checks for these decisions
pass in the suite.

### Consumer exceptions and release gates

Verified both remote tips for eight consumers. Seven next branches still
invited the retired workflow. One of those also listed retired commands in
its project naming rule. The game prohibited the advisor on next and main.
Two other main branches retained old workflow guidance. The eight exact
next-only corrections passed `git apply --check` in disposable copies at
their recorded tips. Private names, refs and diffs are in the separate
owner handoff. Until the applicable instructions allow the advisor, use
AGENTS.md manually. Any main adoption follows the consumer's own milestone.

Release stays pending authenticated advisor trials, final review, Thomas's
trial and keep decision, authorization to integrate, and checks for the
candidate and required CI before the owner-approved milestone merge
commit. Rerun affected install checks if review changes the plugin tree or
marketplace. Consumer edits and installed plugin updates require separate
authorization.

## Finish

One reviewer checks Review base..HEAD under AGENTS.md. Recheck affected
trials if the reviewed plugin tree or marketplace differs from the tested
candidate. The lead commits Outcome with results, rulings, deferred minors,
unverified checks and the keep decision still pending before ledger cleanup.
Push and keep the branch. Give Thomas the private handoff separately.

Only after Thomas keeps the plan and authorizes integration may it reach
next. Recheck the release candidate and required CI before an owner-approved
next-to-main milestone PR merge commit. Consumer edits and installed plugin
updates require their own authorization.

## Outcome

The two retired guides are gone. AGENTS.md carries the project rules.
Active docs and both manifests describe the local workflow. The audit
skill matches its original bytes outside the orchestrai header.

Review of fb6d9c6..f54389f caught the missing project naming rule.
Commit b9888b4 restored the tm- prefix in AGENTS.md after a failing text
assertion. It passed after the edit. The suite passed 2,919 tests.
No deferred minors. Both the plugin tree and marketplace still match
the tested candidate.

Four isolated installs passed discovery and the saved usage check.
The upgrade trials moved only disposable marketplace refs because main
and the candidate had diverged. The Codex release check used a Git source
because directory sources reject marketplace upgrades. Check the actual
integrated candidate again before release.

Live advisor decisions remain unverified. The isolated profiles had no
login. A separate Codex attempt used a loopback-only endpoint and could
not reach a model. The nine unchanged checkout snapshots show startup
behavior only. Authenticated trials are still needed.

Eight proposed consumer patches passed in disposable copies. The private
handoff is separate. No consumer or installed user plugin changed.
Thomas's trial and keep decision, integration and release remain pending.
