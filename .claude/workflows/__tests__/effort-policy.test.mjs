import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))

describe('skills do not pin fable', () => {
  const FORBIDDEN_MODEL = /fable/i
  const skillsDir = join(__dir, '..', '..', 'skills')

  function frontmatterModel(src) {
    const fm = src.match(/^---\n([\s\S]*?)\n---/)
    return fm?.[1].match(/^model:\s*(\S+)/m)?.[1] ?? ''
  }

  const skillDirs = readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
  for (const dir of skillDirs) {
    test(`${dir}/SKILL.md: frontmatter model: does not name fable`, () => {
      const model = frontmatterModel(readFileSync(join(skillsDir, dir, 'SKILL.md'), 'utf8'))
      assert.ok(
        !FORBIDDEN_MODEL.test(model),
        `${dir}/SKILL.md: frontmatter model: "${model}" names fable; skills do not pin fable`
      )
    })
  }
})
