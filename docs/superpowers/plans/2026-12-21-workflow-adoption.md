# Workflow adoption implementation plan

**Goal** Let both hosts start or resume from advisor without disturbing
legacy users. **Architecture** Units 8 and 9 use a safe first-run path and
an installed plugin workflow separate from advisor.

Review base: a65ea488d66c344ae440e6dda6df0092d6ad3ce3

**Spec** [Autonomous workflow](../specs/2026-12-21-autonomous-workflow-design.md).
Thomas approved all nine units together. Keep the shared plan branch
plan/autonomous-workflow and review the combined change once at the end.

**Execution** One general-purpose developer, superpowers:executing-plans,
Native. No parallel groups. Budget 1 to 3 human hours. Use built-in Node
modules and Git only. Keep the existing flow active for this repo.

## Global constraints

For each task run its targeted node --test file red first and verify the
failure, then green. Use local bare remotes, saved examples and disposable
checkouts only. Test files live in .claude/workflows/__tests__ and tools
in .claude/tools. Run git diff --check and npm test before each commit.
Stage only named files, inspect the staged diff and check whitespace.
Use a conventional commit with a reason in the body. Push each task to
origin plan/autonomous-workflow, then record the ledger line. Stop after
two failed fixes for the same check. Leave review and cleanup to the lead.

## Approach

- Pays with: Replace the advisor's unconditional separate plan confirmation
  and trial and keep prompts with a mode-specific handoff. Preserve these
  requirements for legacy users. Replace the unconfigured setup-only rule
  with explicit first-run detection. Keep the existing line cap.

## Done means

- [ ] New personal repos initialize once. Upgrade previews preserve project
  instructions and identify stale targets. Legacy repos keep their decisions.
- [ ] The installed advisor routes to a complete executable workflow on
  both hosts. Local trials exercise the flow and interruption recovery.

## Not now

No live consumer updates, host cache edits, integration cutovers or releases.

## Task 1. Initialize and preview upgrades

- [ ] Add workflow-setup.test.mjs with disposable bare origins for fresh,
  existing and ambiguous setups, changed evidence, repeated setup, unique
  instructions, conflicting rules and unsafe paths. Verify red.
- [ ] Create workflow-setup.mjs and .claude/skills/tm-advisor/setup.md.
  Detect new personal setups before resolution. Require verified ownership
  and permissions, preserve unique instructions, avoid symlinks, detect
  project commands without running them and prepare minimal local rules.
  Use dev only when both integration heads are absent. Keep existing next
  or dev. Stage proposed edits on isolated setup branches. Provide exact
  upgrade diffs with target identities for one consolidated decision. Recheck
  before applying. Hold ambiguity. Never overwrite local work or push main.
- [ ] Verify idempotence, commit, push and record the ledger.

## Task 2. Connect entry and trial both hosts

- [ ] Add workflow-entry.test.mjs and update affected assertions in
  light-flow-text.test.mjs. Pin both legacy decisions and the opt-in path,
  including start, interruption, integration, completion and release. Verify red.
- [ ] Connect .claude/skills/tm-advisor/SKILL.md to setup and workflow-mode,
  then hand off to autonomous.md in that directory. Use the actual tool
  interfaces and reference the session, integration and completion guides.
  Ensure repository restrictions take priority and advisor never runs a PR.
  Update README.md, NEW-PROJECT-SETUP.md and the workflow section of
  docs/architecture/operating-model.md for the approved opt-in design.
- [ ] Exercise the installed layout on both hosts using disposable profiles
  and repositories. Check fresh and upgraded paths, interrupted work,
  competing integrations and stale releases. Record exactly what ran and
  any unavailable live trials. Verify, commit, push and record the ledger.

## Outcome

Implemented in fab96cc and 14aea27. The setup helper replaces the
unconditional setup guidance. Legacy prompts remain scoped to legacy
repos. Ambiguous upgrades require an exact manual preview. Review fixed
a declaration placed inside a fenced example. The regression failed
before 7851cf1 and passed afterward.

The lead installed 7851cf1 from a disposable Git marketplace on Claude
Code 2.1.353 and Codex CLI 0.179.0, both fresh and upgraded from a65ea48.
All four payloads matched the candidate. Each passed all 28 installed
workflow tests. Both profile pairs passed the cross-host pause, resume,
next integration and release preview trial. Tests exercised the installed
tools. Live model conversations and consumer rollouts remain unverified.

Independent review covered a65ea48 through 7851cf1. All 3,053 tests
passed. No deferred minor findings. The branch remains with Thomas
for the existing keep and integration decisions.
