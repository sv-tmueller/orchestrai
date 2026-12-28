---
name: tm-repo-guard
description: Show the branch protection of each repository of Thomas. After a confirmation, write the protection of one repository.
disable-model-invocation: true
argument-hint: "[apply <repo>]"
---

# Repository guard

The guard is the branch protection on GitHub and nothing else.
The script `repo-guard.mjs` is in the folder of this skill. In each command, `<folder>` is the path of that folder.
Run only this script. Give each command a time limit of 5 minutes.
Do not change the protection with a different command.

## Check

Without an argument, do a check. It only reads.

```sh
node "<folder>/repo-guard.mjs"
```

1. Show the full output with no change.
2. If the exit code is 1, a read failed. Tell Thomas the message, and do not try again.

For each repository, the line `protection` gives one of these states:

- `rule with required checks`: GitHub refuses a merge if a required check is not green.
- `rule with no required checks`: the rule is there, but it holds no check.
- `no rule`: the default branch has no protection.
- `not available on the current plan`: GitHub gives no protection for this repository.

The line `up to date required` tells if GitHub refuses a merge of a branch that does not have the newest commits of the default branch.

## Apply

Apply writes the protection of one repository. It makes one write.

1. Run the preview. It writes nothing:

   ```sh
   node "<folder>/repo-guard.mjs" apply <repo>
   ```

2. Show Thomas the full preview. Ask for a fresh yes.
3. After the yes, run the command again with `--confirm <token>`. Use the exact token from this preview.
4. Show the result. The script reads the protection again after the write.

- An approval is for one preview only. If the script refuses or the write fails, tell Thomas and stop.
- For a second try, make a new preview and ask for a new yes.
- The script refuses a repository of an organization. Do not go around a refusal.
