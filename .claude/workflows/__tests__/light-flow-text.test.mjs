/**
 * Pins the local advisor and the documentation still present until stage 5.
 */

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const docPath = join(__dir, '..', '..', '..', 'docs', 'architecture', 'light-flow.md')
const skillsDir = join(__dir, '..', '..', 'skills')

describe('light flow doc', () => {
  const raw = readFileSync(docPath, 'utf8')
  const text = raw.replace(/\s+/g, ' ')

  test('has the six sections', () => {
    for (const heading of [
      '## Advisor',
      '## Issue body',
      '## Kickoff',
      '## Review gate',
      '## Merge gate',
      '## Resume',
    ]) {
      assert.ok(
        raw.split('\n').some((line) => line.trim() === heading),
        `missing heading ${heading}`
      )
    }
  })

  test('states the review gate', () => {
    assert.ok(text.includes('size:M'), 'size:M')
    for (const path of [
      '.claude/agents',
      '.claude/skills',
      '.claude/workflows',
      '.github/workflows',
      'dependency manifest',
    ]) {
      assert.ok(text.includes(path), `risky path ${path}`)
    }
    assert.ok(text.includes('DONE_WITH_CONCERNS'), 'DONE_WITH_CONCERNS')
  })

  test('caps fix rounds at 2', () => {
    assert.ok(text.includes('2 fix rounds'))
  })

  test('issue body template', () => {
    for (const heading of [
      '## What to build',
      '## Approach',
      '## Acceptance criteria',
      '## Non-goals',
    ]) {
      assert.ok(text.includes(heading), `missing template heading ${heading}`)
    }
  })

  test('ties orchestrai/review to the head the reviewer tested', () => {
    assert.ok(text.includes('starts with the head SHA'), 'CHECKS line starts with the SHA')
    assert.ok(text.includes('equals the PR head'), 'status posted only when the SHA equals the PR head')
  })

  test('queues auto merge only on a protected default branch', () => {
    assert.ok(text.includes('allow_auto_merge'))
    assert.ok(text.includes('default branch is protected'))
    assert.ok(text.includes('waiting for a human merge'))
  })

  test('does not carry a behind-main rule, and says a conflict goes to a developer', () => {
    assert.ok(!text.includes('update-branch'), 'update-branch rule is gone')
    assert.ok(!/\bstrict\b/.test(text), 'main protection is no longer strict')
    assert.ok(text.includes('DIRTY'))
    assert.ok(text.includes('merge main and resolve'))
    assert.ok(text.includes('review gate runs again'))
  })

  test('documents ports, log names, final reports and the wave-end sweep (#676)', () => {
    assert.ok(text.includes('`20000 + <issue number>`'))
    assert.ok(text.includes('`check-<issue>.log`'))
    assert.match(text, /`STATUS:` or `VERDICT:` line is final/)
    assert.ok(text.includes('`readlink /proc/<pid>/cwd`'))
    assert.ok(text.includes('`lsof -a -d cwd -p <pid>`'))
    assert.ok(text.includes('by process id'))
    assert.ok(text.includes('never by name pattern'))
    assert.match(text, /clean wave worktree with HEAD on origin[^.]*still `locked`[^.]*is unlocked/)
    assert.match(text, /never the main worktree/)
    assert.match(text, /removes? every[^.]*`\.claude\/worktrees\/agent-\*`[^.]*on origin[^.]*without force/)
  })

  test('says how an issue is sized, resumed and unblocked, and what a red CHECKS line does', () => {
    assert.ok(text.includes('sizes an unsized issue itself'), 'the lead sizes an unsized issue')
    assert.ok(text.includes('closingIssuesReferences'), 'how to find the PR on a resume')
    assert.ok(text.includes('starts in the same run'), 'a blocker that merges mid-run')
    assert.match(text, /did not exit 0[^.]*fix round[^.]*counts toward the cap/)
    assert.ok(text.includes('Sonnet'), 'the Sonnet fallback')
  })
})

describe('must-not-break line in the Approach', () => {
  const read = (...parts) => readFileSync(join(__dir, '..', '..', ...parts), 'utf8')
  const files = {
    'process-core.md': read('process-core.md'),
    'light-flow.md': readFileSync(docPath, 'utf8'),
  }

  for (const [name, src] of Object.entries(files)) {
    test(`${name} names the Must not break: line`, () => {
      assert.ok(src.replace(/\s+/g, ' ').includes('Must not break:'))
    })
  }

})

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

  test('Clean checkout', () => {
    assert.match(advisor, /git status --short --untracked-files=all/)
    assert.match(advisor, /git worktree list/)
    assert.match(advisor, /refresh both origin\/next and origin\/main/)
    assert.match(advisor, /Before switching[^.]*AGENTS\.md/)
    assert.match(advisor, /absent[^.]*tracking next/)
    assert.match(advisor, /strictly behind[^.]*fast-forward only/)
    assert.match(advisor, /another worktree[^.]*point Thomas there/)
    assert.match(advisor, /plan branch[^.]*stay there/)
    assert.match(advisor, /After switching, re-read/)
  })

  test('Checkout and fast-forward protect ignored local files', () => {
    assert.match(advisor, /git switch --no-overwrite-ignore[^.]*tracking/)
    assert.match(advisor, /git merge --ff-only --no-overwrite-ignore origin\/next/)
  })

  test('Current next also checks target instructions before updating', () => {
    assert.match(advisor, /Before switching or fast-forwarding, read AGENTS\.md/)
    assert.match(advisor, /instructions permit[^.]*fast-forward/)
  })

  test('Unsafe checkout', () => {
    assert.match(advisor, /dirty[^.]*detached[^.]*unrelated[^.]*stop/i)
    assert.match(advisor, /fetch fails[^.]*origin\/next is missing[^.]*stop/i)
    assert.match(advisor, /ahead, diverged or uncertain[^.]*stop/)
    assert.match(advisor, /conflict[^.]*fresh session/)
    assert.match(advisor, /unconfigured[^.]*setup guidance only/i)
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
    assert.match(advisor, /new milestone[^.]*first plan branch from next/)
    assert.match(advisor, /design approval before writing-plans/)
    assert.match(advisor, /separate plan confirmation before execution/)
    assert.match(advisor, /Never infer approval from/)
    assert.match(advisor, /low-risk[^.]*exact edit and wait/)
  })

  test('Trial and release', () => {
    assert.match(advisor, /Outcome[^.]*trial[^.]*keep/)
    assert.match(advisor, /kept plan tip[^.]*origin\/next/)
    assert.match(advisor, /milestone tip[^.]*origin\/main/)
    assert.match(advisor, /later backlog commits alone do not reopen/i)
    assert.match(advisor, /tip is unclear[^.]*ask Thomas/)
    assert.match(advisor, /pending checks and the milestone PR step/)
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

describe('docs follow the light flow (#633)', () => {
  const root = join(__dir, '..', '..', '..')
  const read = (rel) => readFileSync(join(root, rel), 'utf8')
  const flat = (rel) => read(rel).replace(/\s+/g, ' ')

  test('team-guide.md shrank and links the flow doc instead of restating it', () => {
    const guide = read('.claude/team-guide.md')
    assert.ok(guide.split('\n').length < 200, 'team-guide.md: line cap hit. Pay with a named deletion or a script, see the line-cap rule in AGENTS.md Guardrails')
    assert.ok(guide.includes('docs/architecture/light-flow.md'))
  })

  test('team-guide.md carries none of the removed pipeline vocabulary', () => {
    const guide = read('.claude/team-guide.md')
    for (const word of [
      /\btester\b/i,
      /plan-status/i,
      /phase:/,
      /track:lean/,
      /runner/i,
      /claimed:/,
      /review owed/i,
      /flagged and re-run/i,
      /dependency environment/i,
      /Limit deaths/,
    ]) {
      assert.ok(!word.test(guide), `team-guide.md still matches ${word}`)
    }
  })

  test('team-guide.md says a Sonnet-fallback APPROVE ships like an Opus one', () => {
    assert.match(flat('.claude/team-guide.md'), /Sonnet[^.]*APPROVE[^.]*ships like/)
  })

  test('team-guide.md names the superpowers skills it does not run next to kickoff (#683)', () => {
    const guide = flat('.claude/team-guide.md')
    assert.match(
      guide,
      /Not used next to `\/tm-kickoff`: subagent-driven-development, executing-plans and writing-plans/,
    )
    assert.match(guide, /Superpowers used: brainstorming[^.]*test-driven-development[^.]*verification-before-completion/)
  })

  test('the architect is on demand and the review status is the only verdict status', () => {
    const guide = flat('.claude/team-guide.md')
    assert.match(guide, /architect[^.]*on demand/)
    assert.ok(guide.includes('orchestrai/review'))
  })

  test('the docs the flow touches name no tester, plan-status, phase: or orchestrai/test', () => {
    for (const rel of [
      'NEW-PROJECT-SETUP.md',
      'docs/team-architecture.md',
      'docs/team-guide-rationale.md',
      'docs/why-the-team.md',
      'docs/architecture/operating-model.md',
      'docs/architecture/role-contracts.md',
      'docs/architecture/adapter-interface.md',
      'docs/architecture/codex-adapter.md',
      'docs/operations/plan-downgrade-runbook.md',
    ]) {
      // The A/B report's file name is a real path, so it is not a mention of the old block.
      const src = read(rel).replaceAll('ab-plan-status-parser', '')
      for (const word of [/\btester\b/i, /orchestrai\/test/, /plan-status/i, /\bphase:/]) {
        assert.ok(!word.test(src), `${rel} still matches ${word}`)
      }
    }
  })

  test('process-core makes the issue body the plan, and names no agent or skill', () => {
    const core = flat('.claude/process-core.md')
    assert.ok(!/sub-plan/i.test(core), 'process-core still asks for a sub-plan')
    assert.ok(core.includes('### Plan in the issue (checkpoint before deep work)'))
    assert.ok(core.includes('`## Approach`'))
    assert.ok(core.includes('`size:M` - 1 to 3 hours.'))
    assert.ok(core.includes('`size:L` - 4 to 6 hours. Split into smaller issues, or checkpoint the plan in steps (below).'))
    assert.ok(!core.includes('How to pick up a task'))
    // The CI section's worked-example path and `cancel-in-progress` were there before the light flow.
    const named = core.replace('cancel-in-progress', '')
    for (const word of [/\barchitect\b/i, /\bdeveloper\b/i, /\bkickoff\b/i, /\btm-/, /in-progress/]) {
      assert.ok(!word.test(named), `process-core matches ${word}`)
    }
    assert.ok(!/sub-plans/.test(flat('AGENTS.md')), 'AGENTS.md still says sub-plans')
  })

  test('README describes the light flow outside its Hermes sections', () => {
    const readme = read('README.md')
    const end = readme.indexOf('## Zone 2')
    assert.ok(end > 0, 'README has a Hermes section')
    const head = readme.slice(0, end)
    assert.ok(head.includes('docs/architecture/light-flow.md'))
    for (const word of [/\btester\b/i, /orchestrai\/test/, /brought up to date/, /lean-allowed/, /dependency environment/i]) {
      assert.ok(!word.test(head), `README head still matches ${word}`)
    }
  })

  test("the fact-checker counts a developer CHECKS line only when the developer is not the claim's author", () => {
    assert.ok(flat('docs/architecture/role-contracts.md').includes("only when the developer is not the claim's author"))
  })
  test('the docs carry no dependency environment rule', () => {
    for (const rel of [
      'docs/architecture/role-contracts.md',
      '.claude/team-guide.md',
      'README.md',
    ]) {
      assert.ok(!/dependency environment/i.test(read(rel)), `${rel} still mentions it`)
    }
  })

  test('the flow doc names the token overview (#655)', () => {
    const doc = readFileSync(docPath, 'utf8').replace(/\s+/g, ' ')
    assert.ok(doc.includes('token-usage.mjs'), 'flow doc names the overview')
    assert.ok(!doc.includes('no wave-end token report'), 'old line is gone')
  })

  test('the flow doc names the scoped re-review: open findings plus the fix diff, full suite', () => {
    const doc = flat('docs/architecture/light-flow.md')
    assert.ok(doc.includes('scoped re-review (the open findings plus the fix diff, full suite)'))
  })

  test('the flow doc finds the PR by closing reference too, and counts red-checks rounds', () => {
    const doc = flat('docs/architecture/light-flow.md')
    assert.ok(!doc.includes('<n> in:body'))
    assert.ok(doc.includes('closingIssuesReferences'))
    assert.ok(doc.includes('Fix round <k>: red checks'))
    assert.match(doc, /Rounds used[^.]*`CHANGES_REQUESTED` review comments plus[^.]*`Fix round <k>: red checks` comments[^.]*cap of 2/)
    assert.ok(doc.includes('Do not search the body text: it also matches a PR that only mentions the number.'))
  })
})

// Shared-file queueing (issue #684): packages that share a non-test file do
// not run at the same time, and the 3-at-once wording stays.
describe('packages that share a non-test file do not run together (#684)', () => {
  const root = join(__dir, '..', '..', '..')
  const flat = (rel) => readFileSync(join(root, rel), 'utf8').replace(/\s+/g, ' ')

  test('the flow doc queues a package that shares a non-test file with a running one', () => {
    const doc = flat('docs/architecture/light-flow.md')
    assert.ok(doc.includes('Up to 3 packages run at once'), 'the 3-at-once wording stays')
    assert.match(doc, /(shares|sharing) a non-test file[^.]*with a running one[^.]*waits until that one has merged, parked, or is left for a human merge/)
    assert.ok(!doc.includes('waits until it'), '"it" can read as the waiting package')
    assert.ok(doc.includes('once its blocker merges'), 'the blocker is named, not #N')
    assert.match(doc, /test files do not count/i)
  })

})

// Fix round 1 resumes the developer seat (issue #690). The fresh dispatch
// stays as the fallback, so a package can still be fixed after a dropped lead
// session, and as round 2.
describe('fix round 1 resumes the developer seat (#690)', () => {
  const root = join(__dir, '..', '..', '..')
  const flat = (rel) => readFileSync(join(root, rel), 'utf8').replace(/\s+/g, ' ')
  const doc = flat('docs/architecture/light-flow.md')

  test('the flow doc sends round 1 to the existing seat, and names the fallback and round 2', () => {
    assert.match(doc, /Reviewer verdict\.[^]*round 1[^.]*developer seat/)
    assert.match(doc, /fresh developer[^.]*(fallback|no seat)/)
    assert.match(doc, /fresh developer[^.]*round 2|round 2[^.]*fresh developer/)
    assert.match(doc, /no seat id/)
    assert.match(doc, /same round/)
  })

  test('the flow doc resumes the seat for a red-checks round too', () => {
    assert.match(doc, /did not exit 0[^.]*fix round[^.]*same seat/)
  })
})
