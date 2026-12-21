import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { cli } from './fixtures/autonomous/repo.mjs'

const file = name => fileURLToPath(new URL('./fixtures/autonomous/' + name, import.meta.url))
const claude = { host: 'claude', file: file('claude-usage.jsonl') }
const codex = { host: 'codex', file: file('codex-usage.jsonl') }
const input = {
  start: '2026-12-21T10:00:00Z', end: '2026-12-21T10:01:00Z',
  coverage: 'complete', sources: [claude, codex, claude, codex]
}

function report(t, data) {
  const cwd = mkdtempSync(join(tmpdir(), 'orchestrai-usage-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  writeFileSync(join(cwd, 'input.json'), JSON.stringify(data))
  const result = cli(cwd, 'completion.mjs', 'input.json')
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(result.stdout, /private fixture text/)
  return JSON.parse(result.stdout)
}

test('counts Claude and Codex events once and prices supported usage only', t => {
  const result = report(t, input)
  assert.equal(result.elapsedMs, 60000)
  assert.equal(result.coverage, 'complete')
  assert.equal(result.events, 4)
  assert.deepEqual(result.models.map(({ model, input, cacheRead, cacheWrite, output }) =>
    [model, input, cacheRead, cacheWrite, output]), [
    ['claude-opus-5-5', 100, 50, 50, 10],
    ['gpt-6.2-sol', 101, 272010, 0, 40],
    ['unknown', 4, 0, 0, 1]
  ])
  assert.equal(result.estimate.status, 'partial')
  assert.deepEqual(result.estimate.unpricedModels, ['unknown'])
  const usd = (950 + 401 + 54704) / 1e6
  assert.ok(Math.abs(result.estimate.usd - usd) < 1e-12)
  assert.ok(Math.abs(result.estimate.eur - usd / 1.0704) < 1e-12)
  assert.equal(result.estimate.rates.codex.retrieved, '2026-12-21')
  assert.equal(result.estimate.fx.date, '2026-12-18')
  assert.equal(result.humanEffort, null)
})

test('reports partial and unavailable coverage and conversion', t => {
  const missing = { host: 'codex', file: file('missing.jsonl') }
  const result = report(t, { ...input, sources: [claude, missing], fx: null,
    humanEstimate: { minutes: 5, basis: 'Comparable manual project' } })
  assert.equal(result.coverage, 'partial')
  assert.equal(result.estimate.status, 'partial')
  assert.equal(result.estimate.eur, null)
  assert.deepEqual(result.humanEffort, { minutes: 5, basis: 'Comparable manual project', savedMinutes: 4 })
  const unavailable = report(t, { ...input, sources: [missing], humanEstimate: { minutes: 5 } })
  assert.equal(unavailable.coverage, 'unavailable')
  assert.equal(unavailable.estimate.usd, null)
  assert.equal(unavailable.humanEffort, null)
})

test('supports dated overrides and a time window', t => {
  const result = report(t, { ...input, sources: [codex], end: '2026-12-21T10:00:21Z',
    rates: { codex: { retrieved: '2026-12-20', source: 'Test',
      models: { 'gpt-6.2-sol': { input: 1, cached: 2, output: 3 } } } },
    fx: { date: '2026-12-20', source: 'Test', usdPerEur: 2 } })
  assert.equal(result.events, 1)
  assert.equal(result.estimate.usd, 180 / 1e6)
  assert.equal(result.estimate.eur, 90 / 1e6)
  assert.equal(result.estimate.fx.date, '2026-12-20')
  assert.equal(result.estimate.rates.codex.retrieved, '2026-12-20')
})
