# Guard policy implementation plan

Use Superpowers executing-plans, Native, one general-purpose developer.
Branch start: 9fe2a181bb896f5cf0ef47a622f5bfd03c8db20e
Review base: 88ebea376c5d475b50124319a4d2976365f7cfe0

[Design](../specs/2026-12-18-guard-policy-design.md). First of two plans.
This plan covers the policy decision. The second covers the trusted
launcher, credential separation and a disposable machine trial. Only
that trial can satisfy the security requirement.

## Done means

- One owner entry selects both enrollment and profile for a verified repo.
- Invalid policy stops startup. A missing or mismatched identity cannot
  grant access. A verified unrelated organization stays exempt.
- Writable marks, session records and remembered owners cannot grant
  access. CLI setup and existing advisory lookups keep working.

## Not now

No hook, account changes, live GitHub writes, bulk enrollment or inbox.
Keep the new path disconnected until the trusted launcher exists.

## Global constraints

Use Node built-ins and fixtures. Work on `plan/guard-policy`. Before
execution Thomas integrates the local profile into `next`. Bring that
dependency into this branch and record the integrated base for review
so the profile implementation receives no second review.

## Review Focus

An unverified or renamed repository must never silently lose enforcement.

### Task 1. Resolve the owner's policy

- [x] Add `.claude/workflows/__tests__/guard-policy.test.mjs`. Start with
      a fixture for `{"repos":[{"id":42,"name":"octo/game","profile":"local"}]}`.
      Run `node --test .claude/workflows/__tests__/guard-policy.test.mjs`
      and confirm that the policy module is missing.
- [x] Create `.claude/guard/policy.mjs`. Export `parsePolicy(text)` returning
      a lookup closure. Require a repos array, positive safe integer IDs,
      canonical owner/repo names and explicit local or full profiles.
      Reject duplicate IDs, case-insensitive duplicate names, malformed
      entries and unknown fields. Only an explicit empty array means no
      enrollments. Do not recover from a failed policy read with defaults.
- [x] Match verified GitHub ID and full name together. Reject partial
      matches, changed ownership, archived enrollments and unknown owner
      types. An enrolled ID transferred to an organization remains a
      mismatch pending owner review. Never exempt it from a cache hit.
      Test these cases and an unrelated verified organization.
- [x] Run the focused tests and `npm test`. Commit and push when green.

### Task 2. Establish the enforced session

- [x] In the same test file, supply a verified owned repo with protections
      matching only local. Assert local passes and full fails even when the
      writable mark says local. Inject forged session and offline organization
      files. Fail the trusted read. Expect refusal with enforcement active.
      Run the focused tests and verify failure before implementation.
- [x] Export `openGuardSession({policyText, expectedRepo, run})` from
      `.claude/guard/policy.mjs`. The trusted launcher supplies all inputs,
      including the workspace identity. Use guarded reads and the existing
      gatherFacts and evaluate functions. Verify the canonical repo, owner
      and default branch before applying the entry. Accept no caller-
      supplied class, profile, mode or list. Never use lookupRepoClass,
      writable caches, the checkout remote or environment to select policy.
- [x] Return a session bound to the verified target. Pass the canonical
      full name and enrollment to decide. On startup failure throw before
      returning a session. The launcher must refuse to start on any error.
      Test missing protection and incomplete answers for both profiles.
      Keep writable mark comparisons diagnostic only.
- [x] Run focused tests and `npm test`. Commit, push and stop at the ledger.

## Machine acceptance for the second plan

Use separate owner and development accounts. Only the owner can install
or replace the launcher, guard, policy and ancestors. Keep the trusted
reader outside the agent account. The agent cannot inherit an admin token,
helper, socket, elevation rights or administrative connector. Restrict its
GitHub credential to the trial repo. On a disposable target prove ordinary
branch work succeeds, rule changes are refused, forged local state has no
effect and missing policy prevents unattended startup. Record the results
before enabling enforcement anywhere. Do not test on a production branch.

## Outcome

Thomas integrated the local profile into next at `88ebea3`. Both tasks
completed and reached origin before a usage limit interrupted the report.
The session resumed from the ledger. One reviewer fixed duplicate JSON
fields and incomplete PR and tree evidence in `5cd03cf`. Both regressions
failed first, then passed. No deferred findings.

The launcher must supply the trusted target as `{id, name}` and refuse
startup on any error. Missing identity, missing protection, an omitted
status check field or a truncated file tree stops startup. Explicit null
status checks are valid. The launcher can report differences with the
CLI preference using `session.compareMark(marked)`. The policy reads
no writable state.

All 4,163 tests passed. A separate fixture allowed a plan branch push,
denied a main push and rejected a changed repository ID. No real push
was attempted in that fixture.

The decision path remains disconnected. The trusted launcher, protected
installation, credential separation and disposable machine trial are
unverified and belong to plan two. No live enforcement was enabled.
