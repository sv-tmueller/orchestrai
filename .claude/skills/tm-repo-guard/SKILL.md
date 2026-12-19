---
name: tm-repo-guard
description: Report branch protection and local setup for your repositories and plugin state for each config directory. Apply local protection to one repository after confirmation.
disable-model-invocation: true
---

You are reading this because the user typed the command, so this skill is
already loaded. Do not call the Skill tool for it.

Use a Bash timeout of 300000 ms. Run only the script below.

## No argument: check

```
node "${CLAUDE_PLUGIN_ROOT:-.claude}/skills/tm-repo-guard/repo-guard.mjs"
```

Print its stdout as is. The script only reads. After the repos it prints one
line per Claude Code config dir: is the plugin installed, is auto update on,
is bypass the default mode in that dir's `settings.json` (`on`, `off`, or
`unknown` when the file could not be read), and is the installed copy the
newest commit. A dir with bypass on and the plugin missing or switched off
gets a `warning:` line under it: the guard ships in the plugin, so it would
not load there. A last `note:` line says what the bypass fact does not cover
(launch flags, aliases, `--settings`, managed settings). A warning does not
change the exit code. Exit 0 means every repo and config dir was read; exit 1
means at least one entry says "could not read", the repo list itself failed, a
config dir or its `settings.json` could not be read, or the newest commit
could not be read. Report that, and do not retry or work around it.

Never switch auto update on, install the plugin or update it from this flow.
That is the owner's step, in `/plugin` in that dir. Never write any settings
file either: the bypass default is the owner's switch.

## Apply to one repository

Preview with `apply <repo>` or `apply <repo> --local`. Both spellings use the
same local protection and machine mark.

```sh
node "${CLAUDE_PLUGIN_ROOT:-.claude}/skills/tm-repo-guard/repo-guard.mjs" apply <repo>
```

Show the entire preview. Ask the owner for a fresh yes, even for a mark alone.
Only after that yes, repeat the command with `--confirm <token>` using the
exact token from this preview. Show the reread result. If the script refuses,
stop. A retry needs a new preview and fresh approval. Report a failed write
and whether the machine mark remains.
