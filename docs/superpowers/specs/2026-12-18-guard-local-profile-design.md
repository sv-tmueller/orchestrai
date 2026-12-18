# Guard local profile

Date: 2026-12-18
Status: revised draft, waiting for approval one
Milestone: Local flow, plan 1
Brief: [Local flow, sections 5.5 and 5.6](2026-12-18-local-flow-rework-brief.md)

## Why

Thomas tries each plan on its branch. Only the milestone gets a PR to
`main`. Nothing posts `orchestrai/review` on that PR. Requiring it blocks
the merge. The guard must let Thomas remove that requirement once and
keep the repo protected on later runs.

Today Check can pass without flow labels. Apply creates them anyway and
plans protection as if they were present. Both paths need the local profile.

## Done means

- [ ] On an owned, active personal repo, `apply <repo> --local` previews
      only the missing machine mark and default branch protection changes.
      A mark alone needs confirmation and makes no GitHub write.
- [ ] A fresh Check and class lookup require verified protection even with
      a mark. Missing, blocked or unreadable protection never passes.
- [ ] Keep existing required checks and add detected CI checks. Always
      exclude `orchestrai/review`, even with old labels. Tests alone never
      trigger CI setup. Leave labels and merge settings untouched.
- [ ] A stale or wrong token writes nothing. A failed mark write stops
      before GitHub. A failed protection write reports failure and allows
      a retry. Organization repos cannot be marked.
- [ ] After success, Check shows `profile: local` and `set up`. A fresh
      lookup returns `personal-set-up`. Plain Apply has nothing to change.
- [ ] Unmarked repos keep today's behaviour. The skill explains the flag,
      confirmation and the need to mark each machine.

## Not now

No hook, enforce list, rule changes, workflow installation, merge method
changes, migration between machines or command to remove the mark.
Leave setup docs and the advisor until after the game trial.

## What the mark means

Thomas picked a per-machine list. It selects a profile. It grants no
permission and cannot prove protection. A shell running as the same user
can edit it. This trial leaves the milestone's protected enforce list
requirement open. Keep enforcement off until that requirement is met.

Use `local-repos.json` in the guard's existing state directory. Share the
path and file helpers without importing the class lookup into the CLI.
Use the injected state directory in lookup and in tests. Match GitHub's
canonical `full_name` in lower case, including after a rename redirects
an old remote. Store sorted, unique names as `{"repos":["owner/name"]}`.

A missing file means an empty list. An unreadable file, invalid JSON or
any invalid owner/name entry means no marks for reads. Refuse to replace
a damaged or unreadable list. Preserve other entries on a confirmed add.
Use the existing private temporary file and rename pattern.

## One protection rule

Check, Apply, its final reread and a fresh lookup use the same profile
and `planChanges`. Default to `full`. Check reads the list once per run.
Lookup keeps today's session cache. Start a new session after changing
the mark, default branch or protection to get a fresh answer.

For `local`, require a known default branch and a present protection rule.
Require PRs, enforce the rule for admins, forbid force pushes and deletion,
require zero approvals and leave the up-to-date requirement off. Keep the
existing refusal for writes that could reset signed commit protection.
Never infer success from an empty list of GitHub writes.

Use the union of currently required names and the existing PR-based CI
detection. Remove only the exact name `orchestrai/review` from both sources.
Show its removal in the plan. A skipped job or ten drafts cannot prove a
check was retired. Thomas removes obsolete requirements by hand. A new
workflow with no observed checks and no required names cannot be detected
from PR history alone. Show that limit in the skill.

Skip the verdict layer, short-track flags and CI setup. Reject `--install`
and `--test` even when the mark selected the profile. Skip label writes
and the settings PATCH explicitly in `buildWrites`. Keep the mark separate
from protection changes so it can never trigger a protection PUT.

## Confirm and recover

Plan mode only reads. Show the mark separately, even when it is the only
action. Bind the token to the target, branch, profile, pending mark and
exact GitHub writes. Recompute before either write. Keep full-profile
tokens unchanged. The skill asks for the owner's yes before confirmation.

Write the mark first. If GitHub fails, report that the mark remains and
return failure. Plain Apply now retries with the local profile. Re-read
the stored profile and actual protection before reporting success.

## Trial

Use fixtures and the existing zero-dependency test runner. For the same
protected repo with auto merge off, verify that a fresh lookup fails
without the mark and passes with it. Then remove protection and verify
that the marked repo fails again.

From the plan branch, preview without changing GitHub.

```sh
node .claude/skills/tm-repo-guard/repo-guard.mjs apply orchestrai --local
```

If only the old verdict and the machine mark need changing, expect two
actions. Stop requiring `orchestrai/review` and mark this machine. Check
that every other required name remains in the proposed protection.
