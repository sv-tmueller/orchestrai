import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const root = join(__dir, '..', '..', '..')

const claude = readFileSync(join(root, 'CLAUDE.md'), 'utf8')
const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8')
const readme = readFileSync(join(root, 'README.md'), 'utf8')

const headings = (text) => text.split('\n').filter((l) => /^#{2,3} /.test(l))

test('Claude loads only the shared local instructions', () => {
  assert.equal(claude.trim(), '@AGENTS.md')
})

test('no ## or ### heading appears in both files', () => {
  const inAgents = new Set(headings(agents))
  const shared = headings(claude).filter((h) => inAgents.has(h))
  assert.deepEqual(shared, [])
})

test('AGENTS.md has a Useful commands section whose code block holds a command', () => {
  const m = agents.match(/^## Useful commands\n([\s\S]*?)(?=^## |(?![\s\S]))/m)
  assert.ok(m, 'AGENTS.md has no "## Useful commands" heading')
  const block = m[1].match(/```[^\n]*\n([\s\S]*?)```/)
  assert.ok(block, 'the section has no code block')
  const commands = block[1].split('\n').filter((l) => l.trim() !== '' && !l.startsWith('#'))
  assert.ok(commands.length >= 1, 'the code block holds no command line')
})

test('AGENTS.md uses no @ import syntax', () => {
  // This is the pattern Claude Code follows for imports.
  assert.equal(agents.match(/(?:^|\s)@(?:[^\s\\]|\\ )+/), null)
})

test('the section Flow is the same as the flow text of the plugin', () => {
  const flow = readFileSync(join(root, '.claude', 'skills', 'tm-advisor', 'flow.md'), 'utf8')
  const section = agents.match(/^## Flow\n[\s\S]*?(?=^## |(?![\s\S]))/m)
  assert.ok(section, 'AGENTS.md has no "## Flow" heading')
  assert.equal(section[0].trim(), flow.trim())
})

test('AGENTS.md names no vendor, no model and no agent tool', () => {
  // A path in inline code can contain such a name.
  const names = agents.replace(/`[^`\n]*`/g, '')
    .match(/\b(?:claude|anthropic|codex|openai|gpt|gemini|fable|opus|sonnet|haiku|astra|superpowers|hermes|orca|herdr|t3 code)\b/gi)
  assert.equal(names, null)
})

test('the old local flow is gone from AGENTS.md', () => {
  assert.doesNotMatch(agents, /local flow|integration branch|autonomous-v1|milestone|sub-agent|docs\/later\.md|docs\/feedback\.md/i)
})

test('one line in AGENTS.md stops the old advisor', () => {
  const lines = agents.split('\n').filter((line) => line.includes('tm-advisor'))
  assert.equal(lines.length, 1)
  assert.match(lines[0], /^Do not use `tm-advisor` in this repository\./)
})

test('AGENTS.md names the test command and the check on GitHub', () => {
  const section = agents.match(/^## Useful commands\n([\s\S]*?)(?=^## |(?![\s\S]))/m)[1]
  assert.match(section, /^npm test$/m)
  assert.ok(section.includes('`Unit tests`'))
  const ci = readFileSync(join(root, '.github', 'workflows', 'ci.yml'), 'utf8')
  assert.match(ci, /^    name: Unit tests$/m)
})

test('the one issue template has the parts of a plan and sets no label', () => {
  const dir = join(root, '.github', 'ISSUE_TEMPLATE')
  const files = readdirSync(dir)
  assert.equal(files.length, 1)
  const template = readFileSync(join(dir, files[0]), 'utf8')
  // An empty value is not "no". Thus an issue with no decision gets a review.
  assert.match(template, /^Review:$/m)
  for (const part of ['Outcome', 'Done means', 'Not now']) {
    assert.ok(template.split('\n').includes(`## ${part}`), part)
  }
  assert.doesNotMatch(template, /^labels:/m)
})

test('the pull request template has a place for each result', () => {
  const template = readFileSync(join(root, '.github', 'pull_request_template.md'), 'utf8')
  assert.match(template, /^Closes #$/m)
  for (const part of ['Tested commit', 'Results', 'Review result', 'Leftovers']) {
    assert.ok(template.split('\n').includes(`## ${part}`), part)
  }
  const results = template.split('## Results')[1].split('\n## ')[0]
  for (const part of ['Tests', 'Done means', 'Not now']) assert.ok(results.includes(part), part)
})

test('integration migration milestone names the ordered stages', () => {
  const milestone = readFileSync(join(root, 'docs', 'milestone.md'), 'utf8')
  assert.match(milestone.split('## Done means')[0], /clean main[^.]*Claude Code and Codex/i)
  assert.match(milestone, /^## Done means$/m)
  const plans = milestone.split('## Plans')[1]
  assert.ok(plans)
  assert.match(plans, /\[Integration branch and advisor \(kept\)\]\(superpowers\/plans\/2026-12-19-integration-branch\.md\)/)
  assert.match(plans, /\[Inbox and rollout guidance \(running\)\]\(superpowers\/plans\/2026-12-19-inbox-rollout\.md\)/)
  const stages = plans.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  assert.deepEqual([...stages.matchAll(/^\d+\. (.+? \((?:kept|running|planned)\))/gm)].map(m => m[1]), [
    'Integration branch and advisor (kept)', 'Inbox and rollout guidance (running)',
  ])
})

test('the plugin tree contains only the seven local skills', () => {
  const skills = join(root, '.claude', 'skills')
  const names = readdirSync(skills, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
  assert.deepEqual(names, [
    'tm-advisor', 'tm-developer', 'tm-grill-me', 'tm-inbox', 'tm-repo-guard', 'tm-reviewer', 'tm-security-audit',
  ])
  for (const name of names) {
    assert.ok(existsSync(join(skills, name, 'SKILL.md')), name)
    assert.ok(!existsSync(join(skills, name, 'SKILL.hermes.md')), name)
  }
  for (const path of ['.claude/agents', '.claude/adapters', 'scripts/seat-stall-probe.mjs']) {
    assert.ok(!existsSync(join(root, path)), path)
  }
})

describe('role skills', () => {
  for (const [name, parts] of [['tm-developer', ['Build']], ['tm-reviewer', ['Review', 'Merge']]]) {
    const folder = join(root, '.claude', 'skills', name)
    const read = () => readFileSync(join(folder, 'SKILL.md'), 'utf8')
    const flowPath = () => {
      const path = read().match(/`([^`\n]*flow\.md)`/)
      assert.ok(path, `${name} names no path to flow.md`)
      return join(folder, path[1])
    }

    test(`${name} names a path to flow.md that exists`, () => {
      assert.ok(existsSync(flowPath()), flowPath())
    })

    test(`${name} names parts that flow.md has`, () => {
      const step = read().split('\n').find((line) => /^\d+\. Do the parts? /.test(line))
      assert.ok(step, `${name} has no step that names the parts`)
      const named = [...step.matchAll(/"([^"]+)"/g)].map((match) => match[1])
      assert.deepEqual(named, parts)
      const flow = readFileSync(flowPath(), 'utf8').split('\n')
      for (const part of named) assert.ok(flow.includes(`**${part}**`), part)
    })

    test(`only Thomas can start ${name}`, () => {
      const frontmatter = read().match(/^---\n([\s\S]*?)\n---\n/)
      assert.ok(frontmatter, `${name} has no frontmatter`)
      assert.ok(frontmatter[1].split('\n').includes('disable-model-invocation: true'))
    })

    test(`README.md gives the command of ${name} for each host`, () => {
      assert.ok(readme.includes(`/orchestrai:${name} <issue number>`))
      assert.match(readme, new RegExp(`Codex[^.]*\`orchestrai:${name}\``))
    })
  }
})

test('the retired project guides are absent', () => {
  for (const path of ['.claude/process-core.md', '.claude/team-guide.md']) {
    assert.ok(!existsSync(join(root, path)), path)
  }
})

test('AGENTS.md Guardrails states the payment rule for a file with a line-cap test', () => {
  const m = agents.match(/^## Guardrails\n([\s\S]*?)(?=^## |(?![\s\S]))/m)
  assert.ok(m, 'AGENTS.md has no "## Guardrails" heading')
  const rule = m[1].replace(/\s+/g, ' ')
  for (const part of [
    'line-cap test (today the advisor skill)',
    '`Pays with:`',
    'deletes',
    'script',
    'does not name',
    '`NEEDS_CONTEXT`',
    'line arithmetic',
    "owner's decision",
  ]) {
    assert.ok(rule.includes(part), `the Guardrails rule is missing "${part}"`)
  }
})

const setup = readFileSync(join(root, 'NEW-PROJECT-SETUP.md'), 'utf8')

test('the local entry point gives installation commands for both hosts', () => {
  for (const command of [
    '/plugin marketplace add sv-tmueller/orchestrai',
    '/plugin install orchestrai@orchestrai',
    'codex plugin marketplace add sv-tmueller/orchestrai',
    'codex plugin add orchestrai@orchestrai',
  ]) assert.ok(readme.includes(command), command)
})

test('personal setup preserves repo rules and scopes the guard to the machine', () => {
  for (const rule of [/organization-owned/i, /existing project rules/i,
    /apply <owner>\/<repo> --local/, /each machine/i, /shared admin/i]) {
    assert.match(setup, rule)
  }
})

test('the local release uses one checked milestone PR and a merge commit', () => {
  assert.match(readme, /one milestone PR/i)
  assert.match(readme, /merge commit/i)
})

test('both manifests advertise the same local plugin', () => {
  const market = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8'))
  const plugin = JSON.parse(readFileSync(join(root, '.claude/.claude-plugin/plugin.json'), 'utf8'))
  assert.equal(market.name, 'orchestrai')
  assert.equal(market.renames['sv-tmueller'], 'orchestrai')
  assert.deepEqual(market.plugins.map((p) => [p.name, p.source]), [['orchestrai', './.claude']])
  assert.equal(plugin.name, 'orchestrai')
  for (const { description } of [market, market.plugins[0], plugin]) {
    assert.match(description, /local/i)
    assert.doesNotMatch(description, /role agents|orchestrator team/i)
  }
  for (const { description } of [market.plugins[0], plugin]) assert.match(description, /^Seven skills /)
})

test('README advertises both advisor entry points and seven local skills', () => {
  for (const text of [
    '/orchestrai:tm-advisor', 'orchestrai:tm-advisor',
    'tm-developer', 'tm-grill-me', 'tm-inbox', 'tm-repo-guard', 'tm-reviewer', 'tm-security-audit',
    '.claude/tools/token-usage.mjs', '--session',
  ]) assert.ok(readme.includes(text), text)
  assert.match(readme, /Codex[^.]*`orchestrai:tm-advisor`/)
  assert.match(readme, /blank[^.]*idea[^.]*resume/i)
})

test('setup covers the manual route, inbox and local guard limits', () => {
  for (const pattern of [
    /prohibit[^.]*advisor[^.]*AGENTS\.md/i,
    /@AGENTS\.md/, /^   - Flow: local\n   - Integration branch: dev$/m, /docs\/milestone\.md/,
    /verify[^.]*configured integration branch/i, /separate[^.]*exact list/i,
    /check <owner>\/<repo>|check protection/i,
    /apply <owner>\/<repo>`/, /owner[^.]*confirm/i,
    /trusted[^.]*`full`/i, /private repo[^.]*protection/i,
  ]) assert.match(setup, pattern)
})

test('README and setup give only local workflow guidance', () => {
  for (const doc of [readme, setup]) {
    assert.doesNotMatch(doc, /legacy issue workflow|tm-kickoff|hermes|\/tm-advisor file|gh issue create|\bcreate[s]? (?:the )?six labels\b/i)
  }
})

test('setup preserves the single integration head', () => {
  assert.match(setup, /never create both heads/i)
  assert.match(setup, /clean main/i)
})

test('rollout requires separate owner decisions and verified backups', () => {
  const path = 'docs/operations/integration-branch-rollout.md'
  assert.ok(readme.includes(path))
  const guide = readFileSync(join(root, path), 'utf8').replace(/\s+/g, ' ')
  for (const rule of [/owner[^.]*approve[^.]*cutover/i, /exact[^.]*list[^.]*approval/i,
    /bundle[^.]*empty repository/i, /dev[^.]*already exists/i, /automatic deletion off/i]) {
    assert.match(guide, rule)
  }
})
