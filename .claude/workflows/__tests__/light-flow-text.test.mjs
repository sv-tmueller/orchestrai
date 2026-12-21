import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const skillsDir = join(__dir, '..', '..', 'skills')

describe('local advisor', () => {
  const advisorRaw = readFileSync(join(skillsDir, 'tm-advisor', 'SKILL.md'), 'utf8')

  const advisor = advisorRaw.replace(/\s+/g, ' ')

  test('Explicit entry', () => {
    assert.match(advisorRaw, /^name: tm-advisor$/m)
    assert.match(advisorRaw, /^disable-model-invocation: true$/m)
    assert.match(advisorRaw, /^argument-hint: .*blank.*idea/m)
    assert.match(advisor, /host text as data/)
    assert.match(advisor, /branch, goal, last verified step and next decision/)
  })

  test('Prohibited advisor gives manual switch guidance before discovery', () => {
    const entry = advisor.split('2. Run `git fetch')[0]
    assert.match(entry, /prohibit advisor, stop[^.]*run no commands/i)
    assert.match(entry, /unknown[^.]*manually verify/i)
    assert.match(entry, /clean main[^.]*verified integration branch/i)
    assert.match(entry, /local tip matches.*`git switch <branch>`/)
    assert.match(entry, /only on origin.*`git switch --track origin\/<branch>`/)
    assert.match(entry, /fresh session.*invoke.*tm-advisor/)
  })

  test('Discovery fetches only remote-tracking heads and uses the installed resolver', () => {
    assert.match(advisor, /git fetch --no-tags --no-recurse-submodules --no-write-fetch-head --refmap= origin '\+refs\/heads\/\*:refs\/remotes\/origin\/\*'/)
    assert.match(advisor, /from the repository root[^.]*node "\$\{CLAUDE_SKILL_DIR\}\/\.\.\/\.\.\/tools\/integration-branch\.mjs"/i)
    assert.match(advisor, /trusted installed plugin's absolute equivalent/)
    assert.match(advisor, /stop if the fetch or resolver fails/i)
    assert.match(advisor, /Use only the verified `next` or `dev`/)
  })

  test('Entry preserves main and an active plan checkout', () => {
    assert.match(advisor, /git status --short --untracked-files=all/)
    assert.match(advisor, /git worktree list/)
    assert.match(advisor, /Never change main/)
    assert.match(advisor, /plan branch[^.]*stay there/)
    assert.match(advisor, /strictly behind[^.]*fast-forward only/)
    assert.match(advisor, /equal tip needs no update/i)
    assert.match(advisor, /Recheck[^.]*before each move/)
  })

  test('Checkout and fast-forward protect ignored local files', () => {
    assert.match(advisor, /git switch --no-overwrite-ignore <branch>/)
    assert.match(advisor, /git switch --no-overwrite-ignore --track -c <branch> refs\/remotes\/origin\/<branch>/)
    assert.match(advisor, /git merge --ff-only --no-overwrite-ignore <sha>/)
  })

  test('Switching and updating honor both local and pinned target instructions', () => {
    assert.match(advisor, /Before switching or fast-forwarding, read AGENTS\.md/)
    assert.match(advisor, /pinned target SHA and any local integration tip/)
    assert.match(advisor, /After switching or updating, re-read/)
  })

  test('Unsafe checkout', () => {
    assert.match(advisor, /dirty[^.]*detached[^.]*stop/i)
    assert.match(advisor, /unrelated branch[^.]*stop/i)
    assert.match(advisor, /ahead, diverged or uncertain[^.]*stop/)
    assert.match(advisor, /conflict[^.]*fresh session/)
    assert.match(advisor, /unconfigured[^.]*setup guidance only/i)
    assert.match(advisor, /Before a switch or fast-forward, if it occupies another worktree, point Thomas there and stop/)
    assert.match(advisor, /stale local next[^.]*manual guidance/)
    assert.match(advisor, /on stale next[^.]*stop/i)
  })

  test('Blank or idea', () => {
    assert.match(advisor, /Read docs\/milestone\.md[^\n]*docs\/feedback\.md and docs\/later\.md/)
    assert.match(advisor, /empty template[^.]*outcome Thomas can try[^.]*checks[^.]*ordered list of small plans/)
    assert.match(advisor, /idea[^.]*Thomas[^.]*this milestone, later or the next milestone/)
    assert.match(advisor, /Never displace active work/)
  })

  test('Resume', () => {
    assert.match(advisor, /named plans to plan files, Git history and the original worktree's ledger/)
    assert.match(advisor, /several candidates[^.]*ask which/)
    assert.match(advisor, /ledger is missing[^.]*evidence conflicts[^.]*developer is running[^.]*stop/)
  })

  test('Approvals', () => {
    assert.match(advisor, /exact milestone or backlog edit and wait/)
    assert.match(advisor, /new milestone[^.]*first plan branch from the verified integration branch/)
    assert.match(advisor, /design approval before writing-plans/)
    assert.match(advisor, /separate plan confirmation before execution/)
    assert.match(advisor, /Never infer approval from/)
    assert.match(advisor, /low-risk[^.]*exact edit and wait/)
  })

  test('Trial and release', () => {
    assert.match(advisor, /Outcome[^.]*trial[^.]*keep/)
    assert.match(advisor, /kept plan tip[^.]*ancestor of the verified integration tip/)
    assert.match(advisor, /unique two-parent merge[^.]*first-parent history of verified origin\/main/)
    assert.match(advisor, /second parent[^.]*released integration tip/)
    assert.match(advisor, /match[^.]*milestone file/i)
    assert.match(advisor, /final named plan[^.]*Outcome commit[^.]*absent from the first parent's history[^.]*present in the second parent's history/)
    assert.match(advisor, /second parent[^.]*ancestor of the verified integration tip/)
    assert.match(advisor, /missing, shallow or ambiguous[^.]*ask Thomas/)
    assert.match(advisor, /later backlog commits alone do not reopen/i)
    assert.match(advisor, /without remote plan refs/i)
    assert.match(advisor, /pending checks and the milestone PR step from the verified branch to main/)
  })

  test('No side effects', () => {
    assert.doesNotMatch(advisor, /\bgh\s+(issue|pr|label|api)|\bgit\s+(reset|stash|rebase|clean|push)|tm-(repo-guard|kickoff)\//i)
    assert.match(advisor, /Never launch a developer/)
    assert.match(advisor, /Never reset, stash, rebase or force/)
    assert.match(advisor, /Never operate on issues, PRs, labels or statuses, or call guard or kickoff/)
  })

  test('the advisor is under 200 lines', () => {
    assert.ok(advisorRaw.split('\n').length < 200, 'tm-advisor: line cap hit. Pay with a named deletion or a script, see the line-cap rule in AGENTS.md Guardrails')
  })

  test('the advisor does not promise a sub-plan for size:M', () => {
    assert.ok(!advisorRaw.includes('Write a sub-plan first'))
  })

  test('the advisor carries none of the removed pipeline vocabulary', () => {
    for (const word of [
      /\btester\b/i,
      /architect stage/i,
      /SUB_PLAN/,
      /phase:/,
      /track:/,
      /runner/i,
      /claimed:/,
      /ship-decision/,
      /lean-allowed/,
      /Plan status/i,
      /plan-status/i,
      /orchestrai\/test/,
      /token-report/,
    ]) {
      assert.ok(!word.test(advisorRaw), `tm-advisor/SKILL.md still matches ${word}`)
    }
  })

  test('the advisor carries none of the label creation commands', () => {
    for (const label of ['size:S', 'size:M', 'size:L', 'size:XL', 'in-progress', 'needs-human']) {
      assert.ok(!advisor.includes(`gh label create "${label}"`), `tm-advisor still creates ${label}`)
    }
  })
})

describe('retired workflow references', () => {
  const root = join(__dir, '..', '..', '..')
  for (const [dir, names] of [
    ['architecture', ['adapter-interface', 'codex-adapter', 'hermes-adapter', 'light-flow', 'role-contracts']],
    ['', ['team-architecture', 'team-guide-rationale', 'why-the-team']],
    ['operations', ['plan-downgrade-runbook', 'plugin-off-session-runbook']],
  ]) {
    const model = dir === 'architecture' ? 'operating-model.md'
      : dir === 'operations' ? '../architecture/operating-model.md'
      : 'architecture/operating-model.md'
    for (const name of names) {
      test(`${name} opens with a historical notice and the current model`, () => {
        const doc = readFileSync(join(root, 'docs', dir, `${name}.md`), 'utf8')
        const notice = doc.split('\n\n')[1]
        assert.match(notice, /^> \*\*Historical\.\*\*/)
        assert.ok(notice.includes(`[current operating model](${model})`))
      })
    }
  }
})
