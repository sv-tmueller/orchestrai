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
