# Guard isolation trial on the Linux VPS

Review base: fcc550179770d64a990995133113ac21243f6352

Second plan under the [owner-controlled policy design](../specs/2026-12-18-guard-policy-design.md).
Use Superpowers executing-plans, Native, one general-purpose developer.

## Done means

- A trusted startup check opens a fresh policy session before each trial
  job. Any error or absent enrollment prevents the worker from starting.
- The worker cannot replace the guard, policy or target, read the reader's
  credential or obtain the owner's GitHub access. A forged cache has no effect.
- On a disposable repo the worker can push a plan branch and cannot change
  protection. Record actual results separately from fixture results.

## Not now

No production enrollment, general shell hook, Mac rollout, GitHub issue
migration or changes to existing logins. This trial gates startup only.
The OS and GitHub permissions must hold even when the worker skips the CLI.

## Global constraints

Use Node built-ins, systemd and the installed git and gh tools. No tokens
in chat, arguments, repo files, output or logs. Test with fixtures. The
owner installs a reviewed revision from a clean source outside the worker
account. Never run checkout scripts as root. No live setup in unit tests.

## Review Focus

A stale successful check or an inherited credential must never let a worker
start or write after permission is lost.

### Task 1. Check one owner-selected target

- [x] Create `.claude/workflows/__tests__/guard-launch.test.mjs`. Use the
      policy test's repo 42 fixture. Assert startup fails for an empty list,
      a replaced target, unknown identity, incomplete reads, rejected Edit
      and a missing credential. Check local and full success, a forged mark,
      and injected HOME, GH_HOST, GH_TOKEN, PATH and proxy overrides.
- [x] Run `node --test .claude/workflows/__tests__/guard-launch.test.mjs`.
      Expect failure before adding `.claude/guard/launch.mjs`.
- [x] Implement `checkStartup({policyText, expectedRepo, run})` with
      openGuardSession. Require an enrolled profile and an enforced allow
      for an Edit. Reject a main push in the fixture. The installed entry
      takes no arguments. Read policy.json and target.json from the fixed
      owner directory `/etc/orchestrai`. Target contains id and name.
      Only the owner binds this target to the trial workspace.
- [x] Run absolute `/usr/bin/gh` from a clean directory with an explicit
      environment, fixed github.com host, isolated config and a read-only
      reader credential delivered by systemd. Bound time and output.
      Fail closed without printing child output or secret material. Do
      not run git or read any file from the worker workspace as the reader.
      Compare the CLI preference only in the worker, for display.
- [x] Repeat focused tests and `npm test`. Commit and push the plan branch.

### Task 2. Isolate the trial worker

- [x] Add failing checks in the same test file for separate service users,
      separate credentials, a required ordered startup check on every run,
      no retained success and no shell arguments from the workspace.
- [x] Add `ops/guard/orchestrai-check.service` and
      `ops/guard/orchestrai-trial.service`. Use distinct unprivileged
      accounts. Use a oneshot check without RemainAfterExit. Require and
      order it before the worker. Use system units and absolute executable
      paths. Protect system files, hide owner homes, prevent privilege
      escalation and provide only the corresponding credential to each
      unit. Only the worker gets a writable trial workspace. Never give
      either service an owner shell, SSH agent, privileged socket or MCP
      connector. The worker runs a fixed disposable probe, never user code
      from a production repo.
- [x] Document installation and rollback in
      `docs/operations/guard-isolation.md`. Include the reviewed runtime
      file list, reader scope, worker scope, safe secret provisioning and
      checks for writable ancestors, alternate helpers and inherited access.
      Provide a repeatable trial probe in `ops/guard/trial.mjs`. Restrict
      it to the explicitly configured disposable ID and canonical name.
      Refuse redirects. Require independent owner verification of the target.
- [x] Verify units with `systemd-analyze verify` in a staged environment.
      Run focused tests and `npm test`. Commit and push. Stop at the ledger.

## Owner-controlled acceptance after review

Use a fresh disposable repository without workflows or secrets. The owner
configures protection and creates two short-lived, single-repo credentials
outside the agent session. The reader needs read access to protection,
contents, pull requests and labels. The worker needs contents write only.
The existing admin session cannot prove worker isolation.

Run the worker twice. Prove a new plan branch reaches GitHub. Verify that
a request to set the existing protection value on the disposable branch
is refused for lack of administration permission. Treat unrelated errors
as inconclusive. Confirm the rule is unchanged with the trusted reader.
Check denied access to policy writes and reader secrets without printing
any secret. Repeat with forged local state. With policy missing, confirm
a fresh check fails and the worker never starts. Record each result, remove
the trial services and revoke trial credentials. Leave production off.

## Outcome

The launcher and disposable worker are ready for owner testing. The
developer pushed both tasks. One reviewer found a symlink invocation
that returned success without running the check. The regression failed
before the fix in `63b4431` and passed afterward. No deferred findings.

The worker uses a fresh bare Git repository for each plan branch push.
The independently configured disposable ID and canonical name must match
the target. The administration probe addresses the repository by ID.
The owner must keep the name fixed and restrict both tokens to that repo.

All 4,168 tests passed. Both staged units passed systemd-analyze verify.
With only the documented runtime files staged, both entry points refused
unexpected arguments. The reader refused startup without installed policy.

Live acceptance is pending. No accounts, credentials or services were
installed. No trial branch was pushed to a disposable target. Access
denials, fresh service execution, forged-state behavior on the VPS and
unchanged GitHub protection still need the [owner trial](../../operations/guard-isolation.md).
Production enforcement remains off.
