import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const doc = readFileSync(join(__dir, '..', '..', '..', 'docs', 'architecture', 'role-contracts.md'), 'utf8')

test('role-contracts.md exists', () => {
  assert.ok(doc.length > 0)
})

test('role-contracts.md has exactly one LESSONS line', () => {
  assert.equal(doc.split('\n').filter((line) => line.startsWith('LESSONS:')).length, 1)
})

const FLOOR_CONDITIONS = [
  'A test deleted, skipped or weakened, without the PR body saying why.',
  '`--no-verify`, or any other bypassed git hook.',
  'A new dependency with no justification in the PR body.',
  'A CI job with no `timeout-minutes`, or a workflow with no `concurrency` group carrying `cancel-in-progress: true`.',
  'A change touching the full stack, shipped without e2e.',
]

const norm = (s) => s.replace(/\s+/g, ' ')

function assertHasFloor(text, label) {
  const t = norm(text)
  for (const cond of FLOOR_CONDITIONS) {
    assert.ok(t.includes(norm(cond)), `${label} is missing floor condition: ${cond}`)
  }
}

test('role-contracts.md reviewer section carries all five conditions', () => {
  const start = doc.search(/^## reviewer\s*$/m)
  assert.ok(start !== -1, 'no ## reviewer section')
  const rest = doc.slice(start + 1)
  const next = rest.search(/^## /m)
  const section = next === -1 ? rest : rest.slice(0, next)
  assertHasFloor(section, 'role-contracts.md reviewer section')
})
