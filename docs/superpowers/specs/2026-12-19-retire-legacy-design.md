# Start local work with tm-advisor and retire the issue pipeline

Next milestone after [Local flow](../../milestone.md). Thomas chose one
staged release. This revisits the issue intake, dispatch and host decisions
in [the operating model](../../architecture/operating-model.md) and the
removal timing in [the brief](2026-12-18-local-flow-rework-brief.md).
The [released local rules](../../../AGENTS.md) govern the work itself.

## Experience

Thomas opens a project on either host and invokes `/orchestrai:tm-advisor`
in Claude Code or selects `orchestrai:tm-advisor` in Codex. The same
explicitly invoked skill accepts a blank request or an idea in plain text.
It answers in a few lines with the branch, goal, last verified step and
the next decision. It guides the conversation. The repository owns the rules.

For example, on a fresh setup, “No milestone is defined on next. What
should you be able to try when this milestone is done?” On a reviewed plan,
“Trace attribution passed review. Have you tried it, and do you want to
keep it?” A kept milestone already released to main invites a new goal.

## Approaches

- Ship the advisor alone first. This gives earlier access but leaves two
  entry points, old role agents and guard commands that can restore the
  retired check.
- **Selected.** Integrate small plans on next, then publish once. Keep
  one marketplace ID and the existing skill name. Trial the candidate
  in isolated installs before updating users. Git history retains the
  old implementation.

## Advisor decisions

1. Inspect the repository, applicable instructions, branch, status and
   worktrees first. Use Git to refresh origin/next and origin/main and read
   the target instructions before following them. No issue or PR lookup.
   On clean main in a configured repo, switch to an available next at
   origin/next. Create a tracking checkout if needed or fast-forward a
   strictly behind next when the target instructions permit it. A clean current next follows the same rule.
   Never change main. If next is in another worktree, point there.
2. Stay on a current plan branch. Show any local changes before proposing
   work. With dirty files, an unrelated branch, detached HEAD, missing
   origin/next, conflicting instructions, a local next ahead of or diverged from origin/next,
   unverifiable history, or failed fetch, explain what is known and stop before changing
   checkout or files. Never reset, stash, rebase or force. An unconfigured
   target gets setup guidance only. A repo on main may still have the old
   workflow there. If active instructions conflict, ask Thomas to open
   next in a fresh session. Re-read applicable instructions after switching.
3. Read docs/milestone.md and any docs/feedback.md and docs/later.md.
   Missing optional notes are normal. Treat notes as context. Use the
   milestone's named plans, their files, Git history and any local ledger
   to distinguish active work from retained branches. A branch name alone
   cannot show progress. If several plans could be current, ask which.
   A missing ledger on another machine never authorizes restarting a build.
4. With no goal or an empty template, agree on one outcome Thomas can try,
   acceptance checks and an ordered list of small plans. For an active goal,
   route a supplied idea to this milestone, later or the next milestone with
   Thomas. A new idea never silently displaces running work. Propose the
   exact milestone or backlog edit first. Record agreed edits on a plan
   branch from next, using the first plan for a new milestone. No separate
   tracking branch, database or GitHub issue.
5. For a selected plan, use Superpowers brainstorming, then writing-plans
   after design approval. Require separate confirmation before execution.
   On resume, show the next unconfirmed decision. Files, commits, ledger
   lines and an Outcome never prove approval. Ask only for missing evidence.
   If a build is interrupted, locate its original worktree and ledger before
   resuming. Never launch a duplicate developer. If evidence conflicts, stop.
6. Hand off to AGENTS.md for execution, review, trial and owner integration.
   Preserve the exact-edit shortcut and project safety gates. An Outcome
   prompts a trial or keep decision unless already resolved. Once all plans
   are accounted for, show outstanding checks and the milestone PR step.
   Use commit ancestry to distinguish released work from pending integration.
   Check the kept plan tips against origin/next and the milestone tip
   against origin/main. Later backlog commits alone do not reopen a
   released milestone. If the milestone tip is unclear, ask Thomas.
   No automatic keep, merge, issue operation, guard call or release.

## Delivery order

Each numbered stage is a separate plan of at most 1 to 3 human hours.
Split a stage further before starting if needed. Each starts from the
previous kept integration. Keep npm test green at every boundary.

1. **Advisor.** Replace the batch conversation, add scenario checks and
   set docs/milestone.md to this goal. Remove the legacy opt-in from
   orchestrai's active instructions. Resolve mixed tests in place.
   Pays with: delete batch discovery, issue creation, single sign-off,
   kickoff dispatch and verdict reporting from the 188-line advisor.
   Keep the existing less-than-200 line assertion. Do not copy the full workflow into the skill.
2. **Guard.** Keep check and confirmed local Apply for owned personal
   repositories. Accept the existing --local spelling and make plain Apply
   use the same local preview, including a pending machine mark. Remove
   status posting instructions, label creation, merge-setting changes,
   CI installation and their flags and templates. Reject obsolete commands
   without writing. Keep recognition of orchestrai/review only to identify
   and remove the old requirement after confirmation. Preserve real CI,
   required PRs, admin protection and restrictions on force pushes and
   deletion. No writes on unreadable or unavailable protection, organization
   targets, stale confirmation or failed identity checks.
3. **Guard readers.** Align repository classification and trusted policy
   with the local guard. Keep machine marks and trusted enrollment separate.
   An absent mark must not silently enroll a repository.
   My call for a fresh machine is to show protection
   and mark separately. Check and lookupRepoClass report an otherwise
   compliant unmarked personal repo as not set up locally. Apply previews
   just the mark in that case. An existing mark never proves protection.
   Keep the token and owner confirmation for a mark alone. Unknown or
   blocked protection takes precedence. A trusted local policy uses verified
   identity and protection independently of that mark. A trusted full
   entry is obsolete. Refuse it explicitly with migration guidance, never
   reinterpret it as local or unenrolled. Preserve command safeguards,
   owner and ID checks, organization exclusion and conservative handling
   of incomplete evidence. No automatic policy rewrite.
4. **Dispatch removal.** Remove tm-kickoff, its Hermes variant, the Hermes
   advisor variant, all six plugin role agents, .claude/adapters including
   prompts and personas, and the seat stall probe. Preserve the independent
   Claude usage reader and price data under .claude/tools with their tests.
   No automatic transcript reading. Retire only tests and fixtures exclusive
   to deleted behavior. Keep the runner's empty-suite protection.
5. **Docs and release checks.** Remove process-core and team-guide after
   moving any still applicable project rules into AGENTS.md. Keep the
   advisor cap and payment rule. Update both manifests, README, setup and
   active architecture and operations guidance. Mark superseded reference
   material historical. Keep dated decisions, reports and plans intact.
   Remove stale references in the security audit's orchestrai header only.
   Preserve vendored content, licenses and the other independent skills.
   Verify fresh and upgraded installs on both hosts before one checked
   next-to-main milestone PR with a merge commit.

Stage boundaries must preserve working imports. Keep any shared read helpers
needed by the old guard reader until stage 3. Remove dependent tests or
references alongside the code they cover. The builder chooses file layout
and fixture names. Use saved fixtures and isolated repositories for tests.

## Rollout

An installed plugin cannot override a consumer's repository instructions.
The game's trial instructions explicitly prohibit tm-advisor. Seven other next branches
still invite the legacy workflow in 3d-casaplazai, ai-benchmark, api-engine,
cropcast, pitfall, rainmaker-bot and trading-bot. Inventory active rules
before release and show exact corrections separately to Thomas. For the
game, allow the new local advisor while retaining its project rules. Remove
legacy opt-in wording on affected next branches. Keep main changes behind
each project's own milestone. Do not treat an older checkout as migrated.
Test the game with a temporary copy of corrected rules. When a project
forbids invocation, the host must respect that restriction. Document the
manual path via AGENTS.md until those instructions change. No consumer write
is authorized by this design. Preserve private repo visibility and explain
where GitHub protection is unavailable. Guard decisions remain advisory.

## Done means

- [ ] Both hosts offer advisor, inbox, repo guard, grill-me and security
      audit only from this plugin. No retired role or kickoff is loaded.
- [ ] Blank, idea, interrupted plan, pending approval, trial and released
      milestone scenarios lead to the right next question. Unsafe checkout
      and ambiguous resume cases leave work untouched. No implicit GitHub
      issue activity or unapproved execution occurs.
- [ ] Local guard fixtures prove that old labels cannot restore a verdict,
      existing CI survives, obsolete commands cannot write and trusted
      enrollment cannot silently weaken. Existing inbox verification and
      separate closure approval still pass.
- [ ] No active path requires removed files. The full remaining suite
      passes. Record both host trials, consumer exceptions and any unverified
      checks. Publish once through the owner-approved milestone process.

## Not now

No new setup or milestone skill, new host adapter, replacement role agents,
automated cleanup of consumer repos, migration of issues or historical
batches, enforcement hook, credential isolation, changes to live protection
or blanket permission to integrate. No redesign of Superpowers or the
retained skills beyond the compatibility changes above.
