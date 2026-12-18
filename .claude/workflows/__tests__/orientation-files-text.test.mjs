import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const root = join(__dir, '..', '..', '..')

const claude = readFileSync(join(root, 'CLAUDE.md'), 'utf8')
const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8')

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

test('local plans keep approval gates and an owner keep decision', () => {
  assert.match(agents, /approve the design/i)
  assert.match(agents, /approve the plan/i)
  assert.match(agents, /decides whether to keep/i)
})

test('the shortcut needs approval of the exact edit before implementation', () => {
  assert.match(agents, /show the exact edit/i)
  assert.match(agents, /wait for approval/i)
})

test('inbox closure and legacy routing require explicit requests', () => {
  assert.match(agents, /confirm before closing/i)
  assert.match(agents, /explicitly requests the issue workflow/i)
})

test('AGENTS.md Guardrails states the payment rule for a file with a line-cap test', () => {
  const m = agents.match(/^## Guardrails\n([\s\S]*?)(?=^## |(?![\s\S]))/m)
  assert.ok(m, 'AGENTS.md has no "## Guardrails" heading')
  const rule = m[1].replace(/\s+/g, ' ')
  for (const part of [
    'line-cap test',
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
