import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const skillsDir = join(__dir, '..', '..', 'skills')

describe('tm-advisor', () => {
  const advisor = readFileSync(join(skillsDir, 'tm-advisor', 'SKILL.md'), 'utf8')
  const part = (heading) => {
    const text = advisor.split(`\n## ${heading}\n`)[1]
    assert.ok(text, `no part "${heading}"`)
    return text.split('\n## ')[0]
  }

  test('only Thomas can start it', () => {
    const frontmatter = advisor.match(/^---\n([\s\S]*?)\n---\n/)
    assert.ok(frontmatter, 'no frontmatter')
    const lines = frontmatter[1].split('\n')
    assert.ok(lines.includes('name: tm-advisor'))
    assert.ok(lines.includes('disable-model-invocation: true'))
  })

  test('it has fewer than 50 lines', () => {
    assert.ok(advisor.trimEnd().split('\n').length < 50)
  })

  test('the approval comes before the issue, and the label comes last', () => {
    const steps = advisor.split('\n').filter((line) => /^\d+\. /.test(line))
    const at = (pattern) => {
      const index = steps.findIndex((step) => pattern.test(step))
      assert.notEqual(index, -1, `no step matches ${pattern}`)
      return index
    }
    assert.ok(at(/Ask Thomas one question/) < at(/Show Thomas/))
    assert.ok(at(/Show Thomas/) < at(/After the approval, make the issue/))
    const make = part('Make the issue')
    const order = ['gh issue create', 'gh issue view', '--add-label ready'].map((text) => make.indexOf(text))
    assert.ok(order.every((index) => index !== -1), `missing command: ${order}`)
    assert.deepEqual(order, [...order].sort((a, b) => a - b))
  })

  test('the issue text has the parts of the issue template', () => {
    const text = part('Issue text')
    for (const name of [
      '`Review: yes`', '`Review: no`', '`## Outcome`', '`## Done means`', '`## Acceptance tests`', '`## Not now`',
    ]) {
      assert.ok(text.includes(name), name)
    }
  })

  test('without a flow section it gives flow.md and writes nothing', () => {
    const text = part('No flow section')
    assert.ok(text.includes('`flow.md`'))
    assert.match(text, /Write nothing to that repository/)
    assert.doesNotMatch(text, /\bg(?:h|it) /)
  })

  test('it writes nothing before the flow check', () => {
    const steps = advisor.split('\n').filter((line) => /^\d+\. /.test(line))
    const check = steps.findIndex((step) => step.includes('do the part "No flow section"'))
    assert.ok(check > 0, 'no flow check after the read')
    const before = steps.slice(0, check).join('\n')
    assert.ok(before.includes('`gh api "repos/{owner}/{repo}/contents/AGENTS.md?ref=main" -H "Accept: application/vnd.github.raw"`'))
    // A fetch also writes: it moves refs and can make tags.
    assert.doesNotMatch(before, /\b(?:fetch|pull|clone|checkout|switch|worktree|git|gh (?!api "repos))\b/i)
    assert.match(steps[check], /absent/)
  })
})

describe('retired workflow references', () => {
  const root = join(__dir, '..', '..', '..')
  for (const [dir, names] of [
    ['architecture', ['adapter-interface', 'codex-adapter', 'hermes-adapter', 'light-flow', 'role-contracts']],
    ['', ['team-architecture', 'team-guide-rationale', 'why-the-team']],
    ['operations', ['integration-branch-rollout', 'plan-downgrade-runbook', 'plugin-off-session-runbook']],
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
