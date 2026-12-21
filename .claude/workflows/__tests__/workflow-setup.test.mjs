import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('../../tools/workflow-setup.mjs', import.meta.url))
const local = branch => `## Local flow\n- Flow: local\n- Integration branch: ${branch}\n`
const first = '# Project\n\nRun smoke checks before sharing.\n'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-setup-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const origin = join(dir, 'origin.git')
  const cwd = join(dir, 'repo')
  const gitAt = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  gitAt(dir, 'init', '--bare', '--initial-branch=main', origin)
  gitAt(dir, 'init', '--initial-branch=main', cwd)
  const git = (...args) => gitAt(cwd, ...args)
  git('config', 'user.email', 'owner@example.test')
  git('config', 'user.name', 'Owner')
  git('remote', 'add', 'origin', origin)
  const write = (file, data) => writeFileSync(join(cwd, file), data)
  const publish = (branch = 'main') => {
    git('add', '.')
    git('commit', '-m', 'fixture')
    git('push', 'origin', 'HEAD:refs/heads/' + branch)
  }
  write('AGENTS.md', first)
  write('CLAUDE.md', 'Unique Claude instructions.\n')
  write('package.json', '{"scripts":{"test":"exit 99"}}\n')
  publish()
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { cwd, encoding: 'utf8' })
  const json = (...args) => {
    const result = run(...args)
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  return { cwd, origin, git, write, publish, run, json }
}

test('fresh setup pins the origin and diff, preserves instructions, creates dev once', t => {
  const f = fixture(t)
  assert.equal(f.json('inspect').mode, 'fresh')
  assert.match(f.run('preview', '/wrong/origin').stderr, /verified origin/)
  const preview = f.json('preview', f.origin)
  assert.equal(preview.branch, 'dev')
  assert.match(preview.diff, /\+\- OrchestrAI workflow: autonomous-v1/)
  assert.match(preview.diff, /\+@AGENTS.md/)
  assert.match(preview.diff, /\+.*npm test/)
  const main = f.git('rev-parse', 'HEAD')
  const applied = f.json('apply', f.origin, preview.token)
  assert.equal(applied.published, true)
  assert.equal(f.git('branch', '--show-current'), 'main')
  assert.equal(f.git('rev-parse', 'HEAD'), main)
  assert.equal(f.git('status', '--porcelain'), '')
  assert.match(f.git('show', applied.commit + ':AGENTS.md'), /Run smoke checks/)
  assert.match(f.git('show', applied.commit + ':CLAUDE.md'), /^Unique Claude instructions\./)
  assert.equal(f.json('inspect').mode, 'autonomous-v1')
  assert.equal(f.json('preview', f.origin).diff, '')
  assert.match(f.run('apply', f.origin, preview.token).stderr, /preview changed/)
})

test('upgrade keeps next and stages the exact edits without changing existing heads', t => {
  const f = fixture(t)
  f.write('AGENTS.md', first + '\n' + local('next') + '\nApprove the design and plan separately.\n\n## Checks\n- Keep this command.\n')
  f.publish('next')
  const next = f.git('rev-parse', 'HEAD')
  assert.equal(f.json('inspect').mode, 'legacy')
  const preview = f.json('preview', f.origin)
  assert.equal(preview.branch, 'next')
  assert.match(preview.diff, /autonomous-v1/)
  assert.match(preview.diff, /^-Approve the design and plan separately\./m)
  const applied = f.json('apply', f.origin, preview.token)
  assert.equal(applied.published, false)
  assert.equal(f.git('ls-remote', '--heads', 'origin', 'next').split(/\s/)[0], next)
  assert.match(f.git('show', applied.commit + ':AGENTS.md'), /Keep this command\./)
  assert.match(f.git('status', '--porcelain'), /^$/)
  assert.match(f.run('apply', f.origin, preview.token).stderr, /setup branch already exists/)
})

test('changed remote evidence or uncommitted local work invalidates a preview', t => {
  const f = fixture(t)
  const preview = f.json('preview', f.origin)
  f.write('README.md', 'new commit\n')
  f.publish()
  assert.match(f.run('apply', f.origin, preview.token).stderr, /preview changed/)
  const revised = f.json('preview', f.origin)
  f.write('CLAUDE.md', 'local work\n')
  assert.match(f.run('apply', f.origin, revised.token).stderr, /clean checkout/)
  assert.equal(f.git('ls-remote', '--heads', 'origin', 'dev'), '')
})

test('ambiguous integration heads and conflicting repository rules hold', t => {
  const f = fixture(t)
  f.write('AGENTS.md', 'Do not use the advisor.\n')
  f.publish()
  assert.match(f.run('preview', f.origin).stderr, /conflicting/)
  f.git('push', 'origin', 'HEAD:dev', 'HEAD:next')
  assert.match(f.run('inspect').stderr, /ambiguous/)
})

test('tracked and ignored instruction symlinks hold', t => {
  const f = fixture(t)
  f.git('rm', 'CLAUDE.md')
  symlinkSync('AGENTS.md', join(f.cwd, 'CLAUDE.md'))
  f.publish()
  assert.match(f.run('preview', f.origin).stderr, /regular file|symlink/)
  f.git('rm', 'CLAUDE.md')
  f.write('.gitignore', '/CLAUDE.md\n')
  f.publish()
  symlinkSync('AGENTS.md', join(f.cwd, 'CLAUDE.md'))
  assert.match(f.run('preview', f.origin).stderr, /regular file|symlink/)
})

test('holds setup when the proposed declaration would only appear in an example', t => {
  const f = fixture(t)
  f.write('AGENTS.md', first + '\n~~~\n- Integration branch: next\n~~~\n' + local('next'))
  f.publish('next')
  assert.match(f.run('preview', f.origin).stderr, /workflow declaration/)
})
