import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const dir = new URL('../../skills/tm-repo-guard/', import.meta.url)
test('skill requires the same fresh approval for either spelling', () => {
  const skill = readFileSync(new URL('SKILL.md', dir), 'utf8').replace(/\s+/g, ' ')
  for (const phrase of ['apply <repo>', 'apply <repo> --local', 'fresh yes', 'exact token', 'new preview']) {
    assert.ok(skill.includes(phrase), phrase)
  }
  assert.doesNotMatch(skill, /--install|--test|statuses <repo>/)
})

test('retired statuses command fails before running gh', () => {
  for (const flags of [[], ['--local']]) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('repo-guard.mjs', dir)), 'statuses', 'widget', '1', ...flags],
      { encoding: 'utf8', env: { PATH: '' } })
    assert.equal(result.status, 2)
    assert.match(result.stderr, /usage:/)
    assert.doesNotMatch(result.stdout + result.stderr, /confirm token|gh api|statuses <repo>/)
  }
})
