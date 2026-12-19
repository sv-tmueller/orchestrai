/**
 * Pins the light flow doc (docs/architecture/light-flow.md), the one source
 * the Claude kickoff and advisor skills and the Hermes driver follow, and
 * the two Claude skills that implement it.
 *
 * The pins cover the parts that must not drift: the section headings other
 * files link to, the review gate, the fix-round cap, the issue body
 * template, the merge gate and the conflict rule. Whitespace is collapsed
 * first, so re-wrapping a line cannot break a pin.
 */

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const docPath = join(__dir, '..', '..', '..', 'docs', 'architecture', 'light-flow.md')
const skillsDir = join(__dir, '..', '..', 'skills')

const RISKY_PATHS = [
  '.claude/agents',
  '.claude/skills',
  '.claude/workflows',
  '.github/workflows',
]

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

  test('says the same as the kickoff skill about ports, log names, final reports and the wave-end sweep (#676)', () => {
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
    'tm-advisor SKILL.hermes.md': read('skills', 'tm-advisor', 'SKILL.hermes.md'),
    'tm-kickoff SKILL.md': read('skills', 'tm-kickoff', 'SKILL.md'),
    'tm-kickoff SKILL.hermes.md': read('skills', 'tm-kickoff', 'SKILL.hermes.md'),
    'process-core.md': read('process-core.md'),
    'light-flow.md': readFileSync(docPath, 'utf8'),
  }

  for (const [name, src] of Object.entries(files)) {
    test(`${name} names the Must not break: line`, () => {
      assert.ok(src.replace(/\s+/g, ' ').includes('Must not break:'))
    })
  }

  test('the Hermes advisor puts it in the Approach template, not under Acceptance criteria', () => {
    const name = 'tm-advisor SKILL.hermes.md'
    const src = files[name]
    const approach = src.indexOf('## Approach\n<')
    const criteria = src.indexOf('## Acceptance criteria', approach)
    const line = src.indexOf('Must not break:', approach)
    assert.ok(approach >= 0 && line > approach && line < criteria, `${name}: bullet is not inside the Approach template`)
  })

  test('the Hermes advisor shows the line in the approach presented at sign-off', () => {
    const name = 'tm-advisor SKILL.hermes.md'
    const flat = files[name].replace(/\s+/g, ' ')
    const start = flat.indexOf('Present the batch in chat')
    const end = flat.indexOf('## Sign-off', start)
    assert.ok(start >= 0 && end > start, `${name}: sign-off proposal text not found`)
    assert.ok(flat.slice(start, end).includes('Must not break:'), `${name}: the sign-off proposal omits the Must not break: line`)
  })

  test('the hermes kickoff text says a missing Approach section parks the issue, not a missing line', () => {
    const flat = files['tm-kickoff SKILL.hermes.md'].replace(/\s+/g, ' ')
    assert.ok(flat.includes('without an Approach section the gate parks the issue again'))
    assert.ok(!flat.includes('without one the gate parks'))
  })
})

describe('claude skills', () => {
  const read = (name) => readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8')
  const kickoffRaw = read('tm-kickoff')
  const kickoff = kickoffRaw.replace(/\s+/g, ' ')
  const advisorRaw = read('tm-advisor')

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

  test('each skill is under 200 lines', () => {
    assert.ok(kickoffRaw.split('\n').length < 200, 'tm-kickoff: line cap hit. Pay with a named deletion or a script, see the line-cap rule in AGENTS.md Guardrails')
    assert.ok(advisorRaw.split('\n').length < 200, 'tm-advisor: line cap hit. Pay with a named deletion or a script, see the line-cap rule in AGENTS.md Guardrails')
  })

  test('kickoff follows the flow doc and states the review gate', () => {
    assert.ok(kickoff.includes('docs/architecture/light-flow.md'))
    for (const path of RISKY_PATHS) assert.ok(kickoff.includes(path), `risky path ${path}`)
    assert.ok(kickoff.includes('dependency manifest or lockfile'))
    assert.ok(kickoff.includes('size:M'))
    assert.ok(kickoff.includes('DONE_WITH_CONCERNS'))
  })

  test('kickoff posts the review status the flow doc names', () => {
    assert.ok(kickoff.includes('orchestrai/review'))
    assert.ok(kickoff.includes('approved by reviewer'))
    assert.ok(kickoff.includes('not required (size S)'))
    assert.ok(kickoff.includes('needs-human'))
    assert.ok(kickoff.includes('2 fix rounds'))
  })

  test('kickoff adds an Approach comment to an issue that has none', () => {
    assert.match(kickoff, /no `## Approach` section[^.]*comment/)
    assert.ok(kickoff.includes('never dispatches a developer with no plan'))
  })

  test('kickoff resume runs the gate for a PR with no review comment', () => {
    assert.ok(kickoff.includes('no review comment'))
    assert.match(kickoff, /size S[^.]*gate[^.]*not a new developer dispatch/)
  })

  test('kickoff posts the status only when the reviewed SHA equals the PR head', () => {
    assert.ok(kickoff.includes('equals the PR head'))
    assert.ok(kickoff.includes('starts with the head SHA'))
  })

  test('kickoff queues auto merge only on a protected default branch', () => {
    assert.ok(kickoff.includes('allow_auto_merge'))
    assert.ok(kickoff.includes('--jq .protected'))
    assert.ok(kickoff.includes('rules/branches/<default> --jq length'))
    assert.ok(kickoff.includes('waiting for a human merge'))
  })

  test('kickoff has no behind-main rule and sends a DIRTY PR to a developer', () => {
    assert.ok(!kickoff.includes('update-branch'), 'update-branch rule is gone')
    assert.ok(!/\bBEHIND\b/.test(kickoff), 'BEHIND is no longer handled')
    assert.ok(kickoff.includes('`DIRTY`'))
    assert.ok(kickoff.includes('merge origin/main and resolve'))
    assert.ok(kickoff.includes('review gate runs again'))
  })

  test('kickoff sends a gate-skipped package with a red CHECKS line back as a fix round', () => {
    assert.match(kickoff, /did not exit 0[^.]*fix round/)
    assert.match(kickoff, /red checks` first[^.]*counts toward the cap of 2/)
  })

  test('kickoff sizes an unsized issue itself and splits only L and XL', () => {
    assert.match(kickoff, /Unsized: you size it[^.]*S or M[^.]*label it/)
    assert.match(kickoff, /`size:L` or `size:XL`: do not run it\. Ask the architect for a `JOB: SPLIT_PROPOSAL`/)
  })

  test('kickoff resumes an in-progress issue or an open PR, and says how to find the PR', () => {
    assert.match(kickoff, /`in-progress` or an open PR[^.]*resumes/)
    assert.ok(kickoff.includes('gh pr list --state open --limit 100 --json number,headRefName,closingIssuesReferences'))
  })

  test('kickoff starts a blocked issue in the same run once its blocker merges', () => {
    assert.match(kickoff, /blocker merges during the run[^.]*start/i)
  })

  test('kickoff ships a Sonnet-fallback APPROVE like any APPROVE', () => {
    assert.ok(kickoff.includes('A Sonnet-fallback `APPROVE` ships like any `APPROVE`'))
  })

  test('kickoff prunes worktrees at wave end, and never force-removes a dirty one', () => {
    assert.ok(kickoff.includes('git worktree prune'))
    assert.match(
      kickoff,
      /remove each `\.claude\/worktrees\/agent-\*` worktree[^.]*with HEAD on origin[^.]*no uncommitted changes/,
      'the prune removes each clean agent worktree that is on origin'
    )
    assert.ok(kickoff.includes('git branch -r --contains <sha>'))
    assert.ok(kickoff.includes('Never force-remove a dirty one'))
  })

  // Issue #676: seats left never-ending wait loops behind the check suite.
  test('kickoff gives each package its own port and log name, and treats a STATUS or VERDICT report as final', () => {
    const start = kickoff.indexOf('## 2. Per package')
    const end = kickoff.indexOf('## 3.')
    const section = kickoff.slice(start, end)
    assert.ok(section.includes('`20000 + <issue number>`'), 'the fixed port rule')
    assert.ok(section.includes('`check-<issue>.log`'), 'the log name')
    assert.ok(section.includes('every developer and reviewer dispatch'), 'both seats get them')
    assert.match(section, /`STATUS:` or `VERDICT:` line is final[^.]*still waiting on background work/)
  })

  test('kickoff sweeps leftover processes of this wave by process id, before the worktree prune', () => {
    const start = kickoff.indexOf('## 6. Wave end')
    const section = kickoff.slice(start)
    const sweep = section.indexOf('`readlink /proc/<pid>/cwd`')
    assert.ok(sweep >= 0, 'the Linux listing command')
    assert.ok(section.includes('`lsof -a -d cwd -p <pid>`'), 'the macOS listing command')
    assert.ok(sweep < section.indexOf('git worktree prune'), 'the sweep comes before the prune')
    assert.ok(section.includes('by process id'), 'stopped by id')
    assert.ok(section.includes('never by name pattern'), 'no name patterns')
    assert.match(
      section,
      /Only worktrees under `\.claude\/worktrees\/agent-\*` count, never the main worktree/,
      'the sweep never reaches the main checkout'
    )
    assert.ok(
      section.indexOf('never the main worktree') < sweep,
      'the path filter comes before the process listing'
    )
    assert.ok(section.includes('wave branch on origin'), 'detached HEAD belongs by wave branch')
    assert.ok(section.includes('git worktree unlock'), 'a locked wave worktree is unlocked')
    assert.match(
      section,
      /A clean wave worktree with HEAD on origin still `locked` is unlocked/,
      'only a clean wave worktree on origin is unlocked'
    )
    assert.ok(section.includes('stop each in a wave worktree'), 'the stop covers wave worktrees only')
    assert.ok(section.includes('For each pid from `ps -eo pid=`, read its cwd'), 'pids from ps, cwd from readlink or lsof')
    assert.ok(section.indexOf('git worktree unlock') < section.indexOf('git worktree prune'), 'unlock before prune')
  })

  test('kickoff is complete on its own and names the flow doc as a design reference only', () => {
    assert.ok(kickoff.includes('complete on its own'))
    assert.ok(kickoff.includes('orchestrai repo only'))
  })

  test('the size:M label no longer promises a sub-plan, in either skill', () => {
    assert.ok(!kickoffRaw.includes('Write a sub-plan first'))
    assert.ok(!advisorRaw.includes('Write a sub-plan first'))
  })

  test('the reviewer may get only a PR number, so the lead passes the PR and the issue', () => {
    assert.ok(kickoff.includes('the PR number and the issue number'))
  })

  for (const name of ['tm-kickoff', 'tm-advisor']) {
    test(`${name} carries none of the removed pipeline's vocabulary`, () => {
      const src = read(name)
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
        assert.ok(!word.test(src), `${name}/SKILL.md still matches ${word}`)
      }
    })
  }

  test('kickoff names token-usage.mjs, and the flow doc names the token overview (#655)', () => {
    const kickoffSrc = read('tm-kickoff')
    assert.ok(kickoffSrc.includes('skills/tm-kickoff/token-usage.mjs'), 'tm-kickoff')
    assert.match(kickoffSrc.replace(/\s+/g, ' '), /run start[^.]*token-usage\.mjs|token-usage\.mjs[^.]*--since/)
    assert.ok(kickoffSrc.includes('never blocks'), 'a failed run never blocks the wave')
    const doc = readFileSync(docPath, 'utf8').replace(/\s+/g, ' ')
    assert.ok(doc.includes('token-usage.mjs'), 'flow doc names the overview')
    assert.ok(!doc.includes('no wave-end token report'), 'old line is gone')
  })

  test('Hermes advisor follows the same flow doc and keeps the sign-off outcomes', () => {
    const advisor = readFileSync(join(skillsDir, 'tm-advisor', 'SKILL.hermes.md'), 'utf8').replace(/\s+/g, ' ')
    assert.ok(advisor.includes('docs/architecture/light-flow.md'))
    assert.ok(advisor.includes('**dispatch**'))
    assert.ok(advisor.includes('**file only**'))
    assert.ok(advisor.includes('Batch: <slug>'))
    for (const heading of ['## What to build', '## Approach', '## Acceptance criteria', '## Non-goals']) {
      assert.ok(advisor.includes(heading), `issue template heading ${heading}`)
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
    const named = core.replace('.claude/skills/tm-repo-guard/templates/ci.yml', '').replace('cancel-in-progress', '')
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
    for (const rel of [
      '.claude/agents/fact-checker.md',
      '.claude/adapters/prompts/fact-checker.md',
      'docs/architecture/role-contracts.md',
    ]) {
      assert.ok(
        flat(rel).includes("only when the developer is not the claim's author"),
        `${rel} lacks the self-evidence rule`
      )
    }
  })

  test('no seat is told about a dependency environment, because the light flow never passes one', () => {
    for (const rel of [
      '.claude/agents/developer.md',
      '.claude/adapters/prompts/developer.md',
      'docs/architecture/role-contracts.md',
      '.claude/team-guide.md',
      'README.md',
    ]) {
      assert.ok(!/dependency environment/i.test(read(rel)), `${rel} still mentions it`)
    }
  })

  test('the kickoff skill counts red-checks fix rounds toward the cap and finds the PR by closing reference', () => {
    const kickoff = flat('.claude/skills/tm-kickoff/SKILL.md')
    assert.ok(kickoff.includes('Fix round <k>: red checks'))
    assert.match(kickoff, /Rounds used[^.]*`CHANGES_REQUESTED` review comments plus[^.]*`Fix round <k>: red checks` comments[^.]*cap of 2/)
    assert.ok(kickoff.includes('Do not search the body text: it also matches a PR that only mentions the number.'))
    assert.ok(!kickoff.includes('<n> in:body'), 'a bare "<n> in:body" search matches any PR that mentions the number')
    assert.ok(kickoff.includes('closingIssuesReferences'))
  })

  // Scoped re-review (issue #682): the lead passes the previous findings and
  // the SHA the last review tested, and the flow doc names the scope.
  test('the kickoff skill dispatches a scoped re-review with the findings and the previous tested SHA', () => {
    const kickoff = flat('.claude/skills/tm-kickoff/SKILL.md')
    assert.ok(kickoff.includes('scoped re-review'))
    assert.ok(kickoff.includes('findings the fix round was given'))
    assert.ok(kickoff.includes('SHA from the previous `CHECKS` line'))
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

  test('the kickoff skill queues it too, reads the files from each Approach, and lets a missing bullet run', () => {
    const kickoff = flat('.claude/skills/tm-kickoff/SKILL.md')
    assert.ok(kickoff.includes('Run up to 3 packages at once'), 'the 3-at-once wording stays')
    assert.match(kickoff, /(shares|sharing) a non-test file[^.]*with a running one[^.]*waits until that one has merged, parked, or is left for a human merge/)
    assert.match(kickoff, /each Approach's files expected to change/)
    assert.match(kickoff, /test files do not count, judged by path/)
    assert.match(kickoff, /No such bullet, no wait/)
    assert.ok(kickoff.includes('Steps within a package are serial'))
  })
})

// Fix round 1 resumes the developer seat (issue #690). The fresh dispatch
// stays as the fallback, so a package can still be fixed after a dropped lead
// session, and as round 2.
describe('fix round 1 resumes the developer seat (#690)', () => {
  const root = join(__dir, '..', '..', '..')
  const flat = (rel) => readFileSync(join(root, rel), 'utf8').replace(/\s+/g, ' ')
  const kickoff = flat('.claude/skills/tm-kickoff/SKILL.md')
  const doc = flat('docs/architecture/light-flow.md')
  const FRESH = 'fetch it, work detached on it, fix exactly these:'

  test('kickoff sends fix round 1 to the package seat with SendMessage, whatever the number of findings', () => {
    assert.match(kickoff, /fix round 1[^.]*developer seat[^.]*`SendMessage`/)
    assert.ok(kickoff.includes('fix round 1 on issue #<n>, branch <branch>: continue in your worktree, fix exactly these:'))
    assert.match(kickoff, /whatever (the number|their number) of findings/)
  })

  test('kickoff resumes the seat for a red-checks round too', () => {
    assert.match(kickoff, /did not exit 0[^.]*fix round[^.]*same (rule|seat)/)
  })

  test('kickoff keeps the fresh dispatch as the fallback and for round 2, and names when it applies', () => {
    assert.ok(kickoff.includes(FRESH), 'the fresh-dispatch wording stays')
    assert.match(kickoff, /fresh developer[^.]*round 2|round 2[^.]*fresh developer/)
    assert.match(kickoff, /no seat id/)
    assert.match(kickoff, /send fails|failed send/)
    assert.match(kickoff, /still no `STATUS:` report/)
    assert.match(kickoff, /same round/)
  })

  test('kickoff asks a silent resumed seat for its report once before any fresh dispatch', () => {
    assert.match(kickoff, /gets a `SendMessage` asking for its report, not a new dispatch/)
  })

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

  test('section 3 and the rounds-used rule are unchanged', () => {
    assert.match(kickoff, /`in-progress` and no PR: restart the developer/)
    assert.match(kickoff, /no review comment: run the review gate/)
    assert.match(kickoff, /Rounds used[^.]*`CHANGES_REQUESTED` review comments plus[^.]*cap of 2/)
  })
})

describe('the skills leave label creation to repo guard (#695)', () => {
  const root = join(__dir, '..', '..', '..')
  const flat = (rel) => readFileSync(join(root, rel), 'utf8').replace(/\s+/g, ' ')
  const kickoff = flat('.claude/skills/tm-kickoff/SKILL.md')
  const advisor = flat('.claude/skills/tm-advisor/SKILL.md')
  const MISSING = /if `gh` reports a missing label, create it with `gh label create <name> --force` and go on/i

  test('neither skill carries the six label create commands', () => {
    for (const [name, text] of [['kickoff', kickoff], ['advisor', advisor]]) {
      for (const label of ['size:S', 'size:M', 'size:L', 'size:XL', 'in-progress', 'needs-human']) {
        assert.ok(!text.includes(`gh label create "${label}"`), `${name} still creates ${label}`)
      }
    }
  })

  test('kickoff keeps one missing-label line', () => {
    assert.match(kickoff, MISSING)
    assert.equal(kickoff.split('gh label create').length - 1, 1)
  })
})
