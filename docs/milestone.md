# Milestone: Local flow

Goal: a solo repo can run the local flow with the repo guard on its side.
Brief: `docs/superpowers/specs/2026-12-18-local-flow-rework-brief.md`.

## Done means

- [ ] The guard has a local profile: a repo marked local counts as set up
      with branch protection on `main` and nothing else.
- [ ] `/tm-repo-guard apply` on a local repo sets protection only: no auto
      merge, no squash setting, no flow labels, no added CI, no
      `orchestrai/review` required check.
- [ ] The local mark lives in the enforce list, outside any file an agent
      can edit.
- [ ] Run 1 (this repo) and run 2 (the game) are measured as the brief's
      section 6, step 5 says.
- [ ] The rest of the brief's section 5.5 is decided: built as plans in this
      milestone, or left out.

## Plans

1. Guard: local profile (brief 5.5, plan 1) - planned

Further plans are decided after run 2 in the game (brief section 6, steps 6
and 7).
