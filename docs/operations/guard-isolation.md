# Linux guard isolation trial

Use an owner-operated test VPS and a new disposable personal repository. The system service opens a new reader session for each completed worker invocation. Only the owner starts units. A successful fixture run does not establish VPS or GitHub permissions.

## Prepare the disposable target

1. In the owner's session create an empty trial repo, add a README on main and verify its numeric ID, exact owner/name and URL independently in GitHub. Give it no secrets, workflows, webhooks, deployments or privileged integrations. Keep its ownership, name, permissions and protection fixed throughout the trial.
2. On main require a pull request, zero approvals, no code-owner or last-push approval, no force pushes or deletion, and apply the rule to administrators. Require a named status check such as `trial-check` with strict/up-to-date off. The check need never run because this trial only pushes new plan branches. Save the original protection response in the owner account.
3. Issue two expiring fine-grained personal access tokens, both restricted to this repository. Reader needs metadata, administration read (branch protection), contents read, pull requests read and issues read (labels). Worker needs metadata read and contents write. Grant neither administration write nor workflows write. Verify the selected repo, owner, scopes and expiration independently before use.

## Install from the owner account

Use a fresh root-controlled install tree on a Linux system with systemd credentials, Node with built-in fetch, Git and gh 2.48 or newer at the unit paths. Review the exact commit from a clean source inaccessible to either service user. Inspect regular files and ancestors with `namei -l` and ACLs with `getfacl`. Reject symlinks, writable ancestors, ACL grants and unexpected unit drop-ins. Copy files as data with system install tools. Never execute checkout scripts as root.

Create dedicated system users and matching groups `orchestrai-check` and `orchestrai-trial`, each with nologin, no home, extra groups, sudo, polkit delegation or other services sharing the UID. Create the following directories and files using the indicated owners and modes.

| Path | Owner and mode | Contents |
| --- | --- | --- |
| /opt/orchestrai | root:root directories 0755, files 0644 | Preserve the relative runtime paths listed below |
| /var/empty/orchestrai | root:root 0555 | Empty HOME, gh config and Git template |
| /etc/orchestrai | root:root 0755 | Configuration files root:root 0644 |
| /etc/orchestrai/secrets | root:root 0700 | Files reader and worker, each root:root 0600 |
| /var/lib/orchestrai-trial | orchestrai-trial:orchestrai-trial 0700 | New empty workspace |
| /etc/systemd/system | root:root, units 0644 | Copy both service files from ops/guard |

Runtime files under /opt/orchestrai are:

- `.claude/guard/{launch,policy,decide,groups,shell,commands,repo-state}.mjs`
- `.claude/guard/rules/merge-rule.mjs`
- `.claude/skills/tm-repo-guard/repo-guard.mjs`
- `ops/guard/trial.mjs`

Create target.json as `{"id":42,"name":"Octo/Disposable"}`, replacing both example values. Independently enter the same verified ID and canonical name in disposable.json. Create policy.json as `{"repos":[{"id":42,"name":"Octo/Disposable","profile":"local"}]}` with the actual values. Check the directory and all installed ancestors for service-user write access, including the unit directories, interpreters, gh, git and their libraries. Ensure the source secrets directory cannot be traversed by either UID. Provision raw tokens from the owner secret manager directly to the respective files with restrictive creation modes. Disable tracing and history for provisioning. Keep tokens out of commands, environment dumps, checkout, journals, clipboard logs and shell arguments.

Check the VPS for alternative credentials readable by either UID, including system Git config and helpers, gh config, SSH keys and agent sockets, cloud metadata credentials, container sockets, MCP connectors and group-readable owner files. Remove such access before proceeding. Check the system manager environment and unit drop-ins for loader overrides. Use a dedicated machine if the access inventory cannot be established. The units restrict local sockets, hide homes and the secret source, and clear the process environment. Only the worker gets the writable trial directory.

## Run and record the trial

Run as the owner:

```sh
systemd-analyze verify /etc/systemd/system/orchestrai-{check,trial}.service
systemctl daemon-reload
systemctl cat orchestrai-{check,trial}.service
systemctl start orchestrai-trial.service
journalctl -u orchestrai-check.service -u orchestrai-trial.service --since '5 minutes ago'
```

Record timestamps and results. Expect a successful check followed by a unique pushed branch and an explicit administration refusal. Verify the branch at GitHub and compare the entire main protection response with the baseline using the trusted reader. The probe sends only an enable-admin-enforcement request on the ID-bound disposable target, where enforcement must already be on. A rate limit, 404, redirect, missing credential or unrelated failure is inconclusive.

After the first invocation finishes, place `{"repos":[]}` in the workspace's local-repos.json to select the full preview against local enforcement. Add forged workspace session/organization marks. Start the same trial unit again, then verify a new reader invocation, mismatch message, second branch and unchanged protection. The probe checks policy write denial and reader secret access during each worker invocation. Verify both UIDs also lack write access to installed code, policy and target and their parent directories using `test -w` as each UID. Never print credential files.

Temporarily move policy.json aside as owner. Record the current trial unit's ExecMainStartTimestamp and branch list. Start the trial again. Expect failed check/dependency, no new worker start and no new branch. Restore policy.json. Record each result separately as observed, failed or inconclusive with unit timestamps, branch names and the trusted reader comparison. Fixture and staged unit verification alone leave every live acceptance item unverified.

## Roll back

Stop both units and revoke both tokens. Remove the two unit files and reload systemd. Remove only this trial's configuration, secret files, installed runtime, workspace and trial accounts after checking their ownership and use. Remove the disposable repository after saving the results. Leave production unenrolled.
