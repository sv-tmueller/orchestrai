# Who can choose the local guard profile?

Thomas chose separate privileges for the Local flow milestone. The proposed change follows the
guard trial at `88ebea3`. Integrate that work into `next` before building.

## What we verified

The trial stores a CLI preference in `local-repos.json`. The process that
runs the agent can change it. Making that file private to the same user
still lets the agent change it.

A fixture supplied a session record for a personal repo. Lookup accepted
both `personal-set-up` and `organization` without a GitHub read. The offline
organization list can also waive checks. The command hook is still unwired.
This is a risk for future enforcement. It has not changed GitHub protection.

## Decision

Thomas controls one list per machine from outside the development account.
Each entry names a personal repo by GitHub repository ID, its expected
owner and name, and its profile (`local` or `full`). Membership selects
enforcement. Use the same entry for both decisions. Show names to Thomas.
A rename or transfer requires fresh verification before accepting the entry.

The trusted launcher reads the list from an owner-controlled location and
supplies it to the guard. On Linux and macOS a protected system directory
can hold it. The development account must be unable to replace the file,
its ancestors, the launcher or its guard code. A check that runs from an
editable checkout is advisory. Never let repo files, HOME, XDG overrides
or a command-line flag select the enforcement policy.

Keep the existing per-machine mark for CLI previews and owner setup.
It cannot grant permission. Show any disagreement with the enforced
profile. Thomas enrolls repos explicitly. Never automatically promote
existing marks into trusted entries.

For enforced decisions, get identity and protection through a trusted
reader with a fixed GitHub host and credentials. Do not reuse writable
session or organization files. Only a trusted process may cache a result
in memory for the session. A denied or incomplete read cannot grant writes.
An unreadable policy must stop unattended startup before the guard can
mistake it for a valid empty list. A verified organization stays exempt.

Keep admin credentials in the owner's session. The development account
needs access to plan branches. It must have no token or helper that can
change branch protection. Test that separation before enabling enforcement.
If both roles share unrestricted credentials, describe the guard as advisory.

## Done means

- [ ] The same protected entry selects enforcement and the local profile.
- [ ] A forged mark, session record or offline organization entry cannot
      turn a refusal into permission. Test each with fixtures.
- [ ] Missing policy, unverifiable identity and unreadable protection fail
      closed. Verified organization repos stay outside personal policy.
- [ ] On a trial machine, demonstrate that the development account cannot
      replace the policy or guard, or administer branch rules. Verify that
      ordinary plan branch work still succeeds. Use a disposable fixture.

## Not now

No bulk enrollment, issue migration, hook rollout or credential changes
in this design review. Do not call the milestone complete from unit tests
alone. A machine without the trusted launcher remains advisory.
