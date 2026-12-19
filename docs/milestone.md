# Milestone: Enter safely from main and move integration to dev

Start local work from clean main with tm-advisor in Claude Code and Codex.
Ship support for both branch names before moving repositories to dev one at a time.

## Done means

- Advisor verifies the declared next or dev head and enters it from permitted
  clean main. It preserves local work and stops on unsafe or ambiguous evidence.
- Inbox save and close preserve issue evidence and reject approvals if the
  verified branch or tip changes. Preview remains available without setup.
- Thomas tries and decides whether to keep each plan. Run the full suite and
  check fresh and upgraded installs on both hosts before Thomas releases the
  compatibility milestone through one checked PR with a merge commit.
- Thomas separately approves each live cutover and the exact list of released
  plan branches to delete. Verify backups, eligibility and results, and record
  migrations and holds in the private rollout inventory.

## Plans

1. [Integration branch and advisor (kept)](superpowers/plans/2026-12-19-integration-branch.md).
2. [Inbox and rollout guidance (running)](superpowers/plans/2026-12-19-inbox-rollout.md).
