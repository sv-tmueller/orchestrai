# Guard local profile: design

Date: 2026-12-18
Status: draft, waiting for approval one
Milestone: Local flow (`docs/milestone.md`), plan 1
Brief: `docs/superpowers/specs/2026-12-18-local-flow-rework-brief.md`, sections 5.5 and 5.6
Size: a small change, about one old `size:M` issue. Short design, no builder check.

## Why

The guard calls a personal repo "set up" only when `/tm-repo-guard` has
nothing left to change: branch protection, the `orchestrai/review` check, auto
merge, squash merge, the flow labels, and CI where the repo has tests. A
local-flow repo wants the branch protection and nothing else. Today such a
repo is "not set up". The day the guard's hook is wired, every write in an
unattended session there is refused, and `apply` puts the old-flow extras
back.

## Done means

- [ ] `apply <repo> --local` shows a plan with protection items only. On
      confirm it marks the repo local on this machine and writes the
      protection. It writes no label, no auto merge or squash setting and no
      CI pull request.
- [ ] In the local profile `orchestrai/review` is never required. Where it is
      required today, the plan lists it as "stop requiring".
- [ ] A marked repo with CI checks keeps them required. A marked repo with
      tests and no CI gets none and is not "needs CI first".
- [ ] After the confirm run, check shows the repo as `set up` with a
      `profile: local` line, and `apply <repo>` says there is nothing to
      change.
- [ ] `lookupRepoClass` answers `personal-set-up` for a marked repo that has
      protection only, and `personal-not-set-up` for the same repo unmarked.
- [ ] A mark file that is missing, unreadable or malformed counts as no mark.
- [ ] An unmarked repo behaves as before. Every existing test passes without
      an edit, except the skill-text test for the new sentences.
- [ ] The skill text says what `--local` does.

## Not now

- The enforce list and the hook. Nothing calls the guard yet, and this plan
  does not change that.
- A command to remove the mark. Edit the file by hand.
- Carrying the mark between machines. Each machine is marked once.
- Checking or setting "merge commits allowed" (brief, decision 10).
- Removing labels, auto merge or squash merge from a repo that has them.
- `NEW-PROJECT-SETUP.md` and `README.md` (plan 2 in the brief).
- Any change to `decide.mjs` or the rule groups.

## Must never happen

- A mark makes a repo count as set up without branch protection on its
  default branch.
- A read error on the mark file loosens anything.
- An organization repo gets marked. `apply` already refuses those.

## Constraints

- `planChanges` stays the one rule for check, apply and the class lookup.
- The script writes only after the owner's yes and the confirm token. The
  mark is part of the plan the token covers.
- Zero dependencies. Tests run against fixtures, never against GitHub.
- `.claude/` changes land in this repo first (template-first).

## Approaches

1. **A list file in the guard's state folder. Picked by Thomas.** Outside the
   repo and every config folder, next to the class lookup's own memory. No
   GitHub write. An unmarked machine sees "not set up", the strict side.
   Cost: each machine is marked once, and an agent with a shell could write
   the file until the later deny group for guard settings exists.
2. **A topic on the GitHub repo.** Both machines see it and it comes with a
   read the lookup already makes. Dropped: setting it is a GitHub write that
   needs a new guard rule, and it keeps one more thing on GitHub.
3. **Wait for the hook's enforce list.** Dropped: the hook is a later batch,
   and building its list here widens the plan.

## Design

**The mark.** `local-repos.json` in the state folder (`defaultStateDir()`:
`~/.local/state/orchestrai`, or under `XDG_STATE_HOME`). Content:
`{ "repos": ["owner/name"] }`, lower case, sorted, the same shape as
`organization-repos.json`. Only the confirm run of `apply --local` writes it.

**The profile.** A fact `profile` with the value `local` or `full`. `full` is
today's behaviour and the default. With `local`, `planChanges`:

- keeps every protection item as it is today: PR required, no approving
  review, force pushes off, deletion off, applies to admins, up to date off;
- requires the repo's own CI checks and nothing else, whatever labels exist;
- never answers "needs CI";
- lists no auto merge and no squash merge change, and raises no short-track
  flag.

`buildWrites` then has no label writes and no repo settings write, only the
protection write when a protection item differs.

**Apply.** `apply <repo> --local` plans with the local profile even when the
machine is not marked yet. When it is not, the plan has one more line, "mark
as local on this machine", and that line counts as a change: a repo that
already matches still gets a token, so a second machine can be marked. The
confirm token covers the profile and the mark. The confirm run writes the
mark first, then the GitHub writes. On a marked repo, `apply <repo>` without
the flag uses the local profile too. `--install` and `--test` with the local
profile are a usage error, as they are today for a repo that needs no CI.

**Check.** Reads the mark list once and evaluates each repo with its profile.
A local repo gets one more output line, `profile: local`. Output for other
repos does not change.

**Class lookup.** `lookupRepoClass` reads the mark list from its `stateDir`
and passes the profile into the same evaluation. The class names do not
change. The answer is remembered per session as today, so a mark set during
a session shows in the next one.

**Skill text.** `tm-repo-guard/SKILL.md` gets the `--local` flag in the apply
section and in its description line.

## Calls I made

- The file name, its shape, and the flag name `--local`.
- A mark with nothing else to change still needs a yes and a token.
- The mark is written before the GitHub writes. If those fail, a second run
  finishes the job.
- The local profile leaves existing labels, auto merge and squash merge
  alone.
- `superpowers:writing-skills` is loaded for the skill text edit, but its
  pressure-test loop is not run for a few usage sentences.

## Left to the builder

- Where the mark functions live. Both `repo-guard.mjs` and `repo-class.mjs`
  need them, and `repo-class.mjs` already imports the other, so no cycle.
- How the profile reaches `planChanges`: a field on the facts or a parameter.
- The exact wording of the new plan and output lines.

## How to try it

From a checkout of the plan branch, plan mode only reads:

```
node .claude/skills/tm-repo-guard/repo-guard.mjs apply orchestrai --local
```

It should list "stop requiring: orchestrai/review" and the mark line, with no
label, auto merge, squash or CI line. The installed plugin copy does not have
the flag until the milestone reaches `main`.
