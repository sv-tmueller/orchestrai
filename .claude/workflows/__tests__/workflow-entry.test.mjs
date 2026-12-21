import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { git, makeRepo, run } from './fixtures/autonomous/repo.mjs'

const source = fileURLToPath(new URL('../..', import.meta.url))
const guide = (plugin, name) => readFileSync(join(plugin, 'skills', 'tm-advisor', name + '.md'), 'utf8')

test('advisor branches to the installed workflow before legacy decisions', () => {
  const advisor = guide(source, 'SKILL')
  const adopted = guide(source, 'autonomous')
  assert.match(advisor, /workflow-setup\.mjs[^\n]*inspect[\s\S]*workflow-mode\.mjs/)
  assert.match(advisor, /autonomous-v1[\s\S]*autonomous\.md[\s\S]*## Legacy/)
  assert.match(advisor, /prohibit advisor,\s*stop and run no commands/)
  assert.match(advisor, /Never launch a developer/)
  assert.match(advisor, /Never operate on issues,\s*PRs/)
  assert.match(adopted, /explicit design approval/)
  assert.match(adopted, /claimed[\s\S]*hold/)
  for (const step of ['session.md', 'integration.md', 'completion.md']) assert.ok(adopted.includes(step))
  assert.doesNotMatch(adopted, /separate plan confirmation|keep decision|try the build/i)
  assert.match(guide(source, 'completion'), /Release these changes to main\?/)
})

test('advisor checks plugin trust with Git before any tool runs', () => {
  const advisor = guide(source, 'SKILL')
  const at = text => { const i = advisor.indexOf(text); assert.notEqual(i, -1, text); return i }
  const fetchStop = at('Stop if the fetch fails')
  const live = at('git ls-remote --heads origin main dev next')
  const firstTool = at('node "$plugin')
  assert.ok(fetchStop < live && live < firstTool)
  assert.match(advisor, /git rev-parse --show-toplevel/)
  assert.match(advisor, /hold[\s\S]*orchestrai:tm-advisor/)
  assert.match(advisor, /workflow-mode\.mjs[\s\S]*HEAD[\s\S]*no further tool/)
  assert.doesNotMatch(advisor, /absolute equivalent|fetch or resolver/)
  assert.ok(advisor.split('\n').length <= 125)
})

test('a blank start runs the preflight and names the three legacy groups', () => {
  const adopted = guide(source, 'autonomous')
  assert.match(adopted, /node "\$plugin\/tools\/advisor-preflight\.mjs" <sha>/)
  assert.match(adopted, /zero sessions/)
  assert.match(adopted, /reviewed, unmerged: confirm disposition/)
  assert.match(adopted, /[Ss]tale records?[\s\S]*note edits/)
  assert.match(adopted, /says nothing about activity/)
  assert.match(adopted, /never blocks/)
})

test('installed layout can resume a plan, integrate it, report, and reject a stale release', t => {
  const { root, cwd } = makeRepo(t)
  const plugin = join(root, 'installed plugin')
  for (const dir of ['tools', 'skills']) cpSync(join(source, dir), join(plugin, dir), { recursive: true })
  const installed = (name, args, expected) => {
    const script = /\$plugin\/(tools\/[a-z-]+\.mjs)/.exec(guide(plugin, name))?.[1]
    assert.ok(script, name)
    const result = run(cwd, process.execPath, join(plugin, script), ...args)
    if (expected) {
      assert.equal(result.status, 1)
      assert.match(result.stderr, expected)
      return
    }
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }

  assert.equal(installed('setup', ['inspect'], /clean checkout/), undefined)
  git(cwd, 'add', 'design.md')
  git(cwd, 'commit', '-m', 'Record design')
  assert.equal(installed('setup', ['inspect']).mode, 'autonomous-v1')
  const mode = run(cwd, process.execPath, join(plugin, 'tools', 'workflow-mode.mjs'))
  assert.equal(mode.status, 0, mode.stderr)
  assert.equal(JSON.parse(mode.stdout).workflow, 'autonomous-v1')

  const id = 'entry'
  const session = (...args) => installed('session', args)
  session('approve', id, 'design.md', 'build')
  const original = session('claim', id)
  const started = session('plan-start', id, original.owner, 'build')
  session('pause', id, original.owner)
  const resumed = session('claim', id)
  assert.deepEqual(resumed.activePlan, started.activePlan)
  assert.notEqual(resumed.owner, original.owner)
  const planFile = 'docs/superpowers/plans/entry.md'
  const worktree = resumed.activePlan.worktree
  mkdirSync(join(worktree, 'docs/superpowers/plans'), { recursive: true })
  writeFileSync(join(worktree, planFile), '# Entry\n\n## Outcome\n\nChecks passed.\n')
  git(worktree, 'add', '.')
  git(worktree, 'commit', '-m', 'Record outcome')
  const sha = git(worktree, 'rev-parse', 'HEAD')
  session('plan-finish', id, resumed.owner, 'build', sha, planFile, 'pass')
  const integration = installed('integration', ['integrate', id, resumed.owner, '--', process.execPath, '-e', ''])
  assert.equal(integration.candidate, git(cwd, 'rev-parse', 'origin/dev'))

  const usage = join(root, 'usage.json')
  writeFileSync(usage, JSON.stringify({
    start: '2026-12-21T10:00:00Z', end: '2026-12-21T10:15:00Z', sources: []
  }))
  const report = installed('completion', [usage])
  assert.equal(report.coverage, 'unavailable')
  const release = (...args) => run(cwd, process.execPath, join(plugin, 'tools', 'release-preview.mjs'), ...args)
  const shown = release('preview')
  assert.equal(shown.status, 0, shown.stderr)
  const { repository, base, head } = JSON.parse(shown.stdout)
  const decision = join(root, 'decision.json')
  writeFileSync(decision, JSON.stringify({ decision: 'approve', repository, base, head }))
  assert.equal(release('handoff', decision).status, 0)
  git(cwd, 'push', 'origin', 'HEAD:refs/heads/main')
  const stale = release('handoff', decision)
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /tips changed/)
})

test('legacy mode still requires separate plan confirmation, trial, and owner integration', t => {
  const { cwd } = makeRepo(t, { autonomous: false })
  const mode = run(cwd, process.execPath, join(source, 'tools', 'workflow-mode.mjs'))
  assert.equal(mode.status, 0, mode.stderr)
  assert.equal(JSON.parse(mode.stdout).workflow, 'legacy')
  const legacy = guide(source, 'SKILL').split('## Legacy flow')[1]
  assert.match(legacy, /separate\s+plan confirmation before execution/)
  assert.match(legacy, /Outcome prompts a trial and a keep decision/)
  assert.match(legacy, /owner integration still due/)
})
