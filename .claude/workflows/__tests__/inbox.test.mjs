import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inbox } from '../../skills/tm-inbox/inbox.mjs'

const repo = { id: 8, full_name: 'octo/game', owner: { type: 'User', id: 7, login: 'octo' }, archived: false }
const issue = n => ({ id: n + 100, number: n, state: 'open', title: 'Same title', body: '$(touch injected)', updated_at: 'rev', comments: 2, repository_url: 'https://api.github.com/repos/octo/game' })
function fixture(t) {
  const cwd = fs.mkdtempSync(join(tmpdir(), 'inbox-'))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  git('init', '-qb', 'next')
  git('remote', 'add', 'origin', 'https://github.com/octo/game.git')
  const rows = new Map(Object.entries({
    user: { id: 7, login: 'octo' }, 'repos/octo/game': structuredClone(repo),
    'repos/octo/game/issues?state=open&per_page=100': [[issue(1), { pull_request: {} }], [issue(2)]],
  }))
  for (const n of [1, 2]) {
    rows.set('repos/octo/game/issues/' + n, issue(n))
    rows.set('repos/octo/game/issues/' + n + '/comments?per_page=100', [1, 2].map(id => [{id, body: 'comment', updated_at: 'rev'}]))
  }
  const api = (path, pages, write) => {
    assert.equal(write, undefined)
    assert.ok(rows.has(path), path)
    const result = rows.get(path)
    return pages ? result.flat() : result
  }
  return { cwd, git, rows, api, run: (cmd = 'preview', input, confirm, transport = api) => inbox(cmd, input, confirm, { cwd, api: transport }) }
}
test('preview reads all issue and comment pages, excludes PRs and preserves untrusted text', t => {
  const f = fixture(t)
  const p = f.run()
  assert.deepEqual(p.issues.map(i => i.number), [1, 2])
  assert.equal(p.issues[0].comments.length, 2)
  assert.equal(p.issues[0].body, '$(touch injected)')
  assert.match(p.issues[0].digest, /^[a-f0-9]{64}$/)
  f.rows.delete('repos/octo/game/issues/2/comments?per_page=100')
  assert.throws(() => f.run())
})
test('identity mismatch stops preview', t => {
  const f = fixture(t)
  for (const patch of [{ full_name: 'octo/new' }, { owner: {...repo.owner, type:'Organization'} }, {owner:{...repo.owner,id:3}}, {archived:true}]) {
    f.rows.set('repos/octo/game', {...repo,...patch})
    assert.throws(() => f.run())
  }
  f.rows.set('repos/octo/game', repo)
  f.git('remote','set-url','--push','origin','git@github.com:octo/other')
  assert.throws(() => f.run())
})
function checkout(f, notes='original note') {
  f.git('config','user.name','Fixture')
  f.git('config','user.email','fixture@example.test')
  fs.mkdirSync(join(f.cwd,'docs'))
  fs.writeFileSync(join(f.cwd,'docs/later.md'),notes)
  f.git('add','docs/later.md')
  f.git('commit','-qm','notes')
  f.git('update-ref','refs/remotes/origin/next',f.git('rev-parse','HEAD'))
  f.git('switch','-qc','plan/inbox-fixture')
}
function selection(p) {
  return {repoId:p.repoId,name:p.name,backlog:p.backlog,items:p.issues.map(({number,digest}) => ({number,digest,summary:'Try [one](bad)'}))}
}
for (const notes of ['original note','original note\n']) test('append linked lines once after ' + JSON.stringify(notes), t => {
  const f = fixture(t)
  checkout(f, notes)
  const result = f.run('save',selection(f.run()))
  assert.equal(result.saved.length,2)
  const body = fs.readFileSync(join(f.cwd,'docs/later.md'),'utf8')
  assert.ok(body.startsWith('original note\n- [#1]'))
  assert.ok(body.includes('Try \\[one\\]'))
  f.git('commit','-qam','save')
  assert.equal(f.run('save',selection(f.run())).existing.length,2)
  const other = selection(f.run())
  other.items[0].summary = 'Another summary'
  assert.equal(f.run('save',other).held.length,1)
  assert.equal(fs.readFileSync(join(f.cwd,'docs/later.md'),'utf8'),body)
})
test('save checks branch, backlog and discussion', t => {
  const f = fixture(t)
  checkout(f)
  const input = selection(f.run())
  f.git('switch','-q','next')
  assert.throws(() => f.run('save',input))
  f.git('switch','-q','plan/inbox-fixture')
  const rows = f.rows.get('repos/octo/game/issues?state=open&per_page=100')
  rows[0][0].body = 'edited'
  assert.equal(f.run('save',input).held.length,1)
  assert.throws(() => f.run('save',input))
  f.git('restore','docs/later.md')
  f.git('update-ref','-d','refs/remotes/origin/next')
  assert.throws(() => f.run('save',input))
  fs.renameSync(join(f.cwd,'docs'),join(f.cwd,'elsewhere'))
  fs.symlinkSync('elsewhere',join(f.cwd,'docs'))
  assert.throws(() => f.run('save',input))
})
const skill = new URL('../../skills/tm-inbox/SKILL.md',import.meta.url)
test('skill requires invocation and approval before save', () => {
  assert.match(fs.readFileSync(skill,'utf8'), /disable-model-invocation: true[\s\S]*explicit yes before saving/i)
})
