import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function run(cwd, executable, ...args) {
  const result = spawnSync(executable, args, { cwd, encoding: 'utf8' })
  if (result.error) throw result.error
  return result
}

export function git(cwd, ...args) {
  const result = run(cwd, 'git', ...args)
  if (result.status !== 0) throw new Error(result.stderr)
  return result.stdout.trim()
}

export function cli(cwd, tool, ...args) {
  const script = fileURLToPath(new URL('../../../../tools/' + tool, import.meta.url))
  return run(cwd, process.execPath, script, ...args)
}

export function makeRepo(t, { autonomous = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'orchestrai-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const origin = join(root, 'origin.git')
  const cwd = join(root, 'repo')
  git(root, 'init', '--bare', '--initial-branch=main', origin)
  git(root, 'clone', origin, cwd)
  git(cwd, 'config', 'user.name', 'Test')
  git(cwd, 'config', 'user.email', 'test@example.invalid')
  writeFileSync(join(cwd, 'AGENTS.md'), [
    '## Local flow', '', '- Flow: local', '- Integration branch: dev',
    ...(autonomous ? ['- OrchestrAI workflow: autonomous-v1'] : []), ''
  ].join('\n'))
  git(cwd, 'add', 'AGENTS.md')
  git(cwd, 'commit', '-m', 'Initial rules')
  git(cwd, 'branch', 'dev')
  git(cwd, 'push', 'origin', 'main', 'dev')
  writeFileSync(join(cwd, 'design.md'), '# Approved design\n')
  return { root, origin, cwd }
}
