import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const folder = new URL('../../skills/tm-persistent/', import.meta.url)
const read = (file) => readFileSync(new URL(file, folder), 'utf8')
const skill = () => read('SKILL.md')

test('tm-persistent is explicit', () => {
  const header = skill().match(/^---\n([\s\S]*?)\n---\n/)?.[1]
  assert.match(header, /^name: tm-persistent$/m)
  assert.match(header, /^disable-model-invocation: true$/m)
  assert.match(read('agents/openai.yaml'), /^policy:\n  allow_implicit_invocation: false$/m)
})

test('the session stops before issue work if it cannot use Persistent mode', () => {
  const start = skill().split('\n## Plan\n')[0]
  assert.match(start, /Thomas activates Persistent mode before he starts/)
  assert.match(start, /Do not activate Persistent mode/)
  assert.match(start, /If this session cannot use Persistent mode, tell Thomas .*Persistent mode.*\.\s+In that case, stop before work on an issue\./)
  assert.match(start, /Thomas must approve the outcome, scope, limits and stop conditions before work starts/)
})

test('the three roles keep their duties and the reviewer has a new session', () => {
  const text = skill()
  for (const role of ['tm-advisor', 'tm-developer', 'tm-reviewer']) {
    assert.ok(text.includes(`../${role}/SKILL.md`), role)
  }
  assert.match(text, /Only the plan session adds the label `ready`/)
  assert.match(text, /start a new session for `tm-reviewer`/)
  assert.match(text, /Do not give the reviewer the developer notes/)
  assert.match(text, /merge only the tested commit when each check is green/)
})

test('the session stops at the plan limits and reports the result from GitHub', () => {
  const text = skill()
  assert.match(text, /Stop before work outside the approved scope/)
  assert.match(text, /If a rule calls for input from Thomas, stop/)
  assert.match(text, /Use GitHub as the source of truth/)
  assert.match(text, /completed issues, pull requests, test results and open work/)
})
