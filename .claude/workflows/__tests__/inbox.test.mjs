import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { declaration, head, rejectedEvidence } from './fixtures/integration-branch/evidence.mjs'
import { inbox } from '../../skills/tm-inbox/inbox.mjs'

const repo = { id: 8, full_name: 'octo/game', owner: { type: 'User', id: 7, login: 'octo' }, archived: false }
const issue = n => ({ id: n + 100, number: n, state: 'open', title: 'Same title', body: '$(touch injected)', updated_at: 'rev', comments: 2, repository_url: 'https://api.github.com/repos/octo/game' })
const base = 'repos/octo/game'
const branches = base + '/branches?per_page=100'
const refPath = branch => base + '/git/ref/heads/' + branch
const treeSha = 'c'.repeat(40)
const blobSha = 'd'.repeat(40)
const commitPath = sha => base + '/git/commits/' + sha
const treePath = base + '/git/trees/' + treeSha
const blobPath = base + '/git/blobs/' + blobSha
function integration(rows, heads, entry) {
  rows.set(branches, heads.map(({ref,sha}) => [{name:ref.split('/').at(-1),commit:{sha}}]))
  for (const {ref,sha} of heads) {
    rows.set(base + '/git/ref/' + ref.slice('refs/'.length), {ref,object:{type:'commit',sha}})
    rows.set(commitPath(sha), {sha,tree:{sha:treeSha}})
  }
  rows.set(treePath, {sha:treeSha,truncated:false,tree:entry ? [
    {path:'AGENTS.md',mode:entry.mode,type:'blob',sha:blobSha,size:entry.bytes.length}
  ] : []})
  if (entry) rows.set(blobPath, {sha:blobSha,encoding:'base64',size:entry.bytes.length,content:entry.bytes.toString('base64')})
}
function setHead(f, branch, sha) {
  integration(f.rows, [{...head(branch),sha}], {mode:'100644',bytes:Buffer.from(declaration(branch))})
}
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
function checkout(f, notes='original note', branch='next') {
  f.git('config','user.name','Fixture')
  f.git('config','user.email','fixture@example.test')
  fs.mkdirSync(join(f.cwd,'docs'))
  fs.writeFileSync(join(f.cwd,'docs/later.md'),notes)
  f.git('add','docs/later.md')
  f.git('commit','-qm','notes')
  const sha = f.git('rev-parse','HEAD')
  f.git('update-ref','refs/remotes/origin/' + branch,sha)
  setHead(f, branch, sha)
  f.git('switch','-qc','plan/inbox-fixture')
}
function selection(p) {
  return {repoId:p.repoId,name:p.name,backlog:p.backlog,integration:p.integration,items:p.issues.map(({number,digest}) => ({number,digest,summary:'Try [one](bad)'}))}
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
function closure(t, branch = 'next') {
  const f = fixture(t)
  checkout(f, 'original note', branch)
  const p = f.run()
  const items = f.run('save',selection(p)).saved
  const input = {name:p.name,repoId:p.repoId,items}
  const sha = 'a'.repeat(40)
  setHead(f, branch, sha)
  const file = {type:'file',path:'docs/later.md',encoding:'base64',content:Buffer.from(items.map(i => i.line).join('\n')).toString('base64')}
  f.rows.set('repos/octo/game/contents/docs/later.md?ref='+sha,file)
  const writes = []
  const close = (token, fail) => f.run('close', input, token, (path,pages,write) => {
    if (!write) return f.api(path,pages)
    const row = f.rows.get(path)
    writes.push(row.number)
    if (row.number === fail) throw Error('unavailable')
    row.state = 'closed'
    return row
  })
  return {f,input,file,writes,close,sha}
}
test('remote exact lines and reviewed revisions control eligibility', t => {
  const {f,input,file,writes,close} = closure(t)
  const {token,eligible} = close()
  assert.deepEqual(eligible,[1,2])
  f.rows.get('repos/octo/game/issues/1/comments?per_page=100')[0][0].body = 'edited'
  assert.deepEqual(close().held,[1])
  assert.throws(() => close(token))
  file.content = Buffer.from('prefix ' + input.items[1].line).toString('base64')
  assert.deepEqual(close().eligible,[])
  input.name = 'other/game'
  assert.throws(() => close())
  assert.deepEqual(writes,[])
})
test('PRs stay held and retry skips closed issues', t => {
  const {f,writes,close} = closure(t)
  const row = f.rows.get('repos/octo/game/issues/2')
  row.pull_request = {}
  assert.deepEqual(close().held,[2])
  delete row.pull_request
  const partial = close(close().token,2)
  assert.deepEqual(partial.closed,[1])
  assert.deepEqual(partial.failed,[2])
  assert.deepEqual(partial.remaining,[2])
  const retry = close()
  assert.deepEqual(retry.skipped,[1])
  assert.deepEqual(close(retry.token).closed,[2])
  assert.deepEqual(writes,[1,2,2])
})
test('closure needs a separate yes after integration', () => {
  assert.match(fs.readFileSync(skill,'utf8'), /separate yes for this exact list/i)
})
test('skill carries reviewed evidence into a later session', () => {
  const guide = fs.readFileSync(skill,'utf8')
  for (const phrase of ['private receipt','outside the repository','absolute path','read docs/later.md']) assert.ok(guide.includes(phrase))
})
for (const change of ['issue','next']) test('stop when ' + change + ' changes during the final comment read', t => {
  const {f,input,writes,close} = closure(t)
  const {token} = close()
  let reads = 0
  const result = f.run('close', input, token, (path,pages,write) => {
    if (write) writes.push(path)
    const value = f.api(path,pages)
    if (path === 'repos/octo/game/issues/1/comments?per_page=100' && ++reads === 2) {
      if (change === 'issue') f.rows.set('repos/octo/game/issues/1', {...issue(1),title:'edited',updated_at:'later'})
      else f.rows.get('repos/octo/game/git/ref/heads/next').object.sha = 'b'.repeat(40)
    }
    return value
  })
  assert.deepEqual(writes,[])
  assert.deepEqual(result.failed,[1])
  assert.deepEqual(result.remaining,[1,2])
})
test('preview distinguishes an empty issue body from an incomplete response', t => {
  const f = fixture(t)
  const row = f.rows.get('repos/octo/game/issues?state=open&per_page=100')[1][0]
  row.body = null
  assert.equal(f.run().issues[1].body,null)
  delete row.body
  assert.throws(() => f.run(), /Unexpected issue/)
})

for (const branch of ['next','dev']) {
  test('save and close bind to ' + branch, t => {
    const {f,sha,close} = closure(t, branch)
    const preview = f.run()
    assert.deepEqual(preview.integration, {branch,sha})
    assert.throws(() => f.run('save', {...selection(preview),integration:null}), /Reviewed integration/)
    assert.deepEqual(close().integration, {branch,sha})
    assert.deepEqual(close(close().token).integration, {branch,sha})
  })
}
for (const [label, heads, entry] of rejectedEvidence.filter(([,heads]) => heads.every(({ref}) => ref.startsWith('refs/heads/')))) {
  test('holds writes with ' + label, t => {
    const {f,input,close,writes} = closure(t)
    const approved = selection(f.run())
    integration(f.rows, heads, entry)
    const p = f.run()
    assert.equal(p.integration,null)
    assert.equal(typeof p.integrationDiagnostic,'string')
    assert.deepEqual(p.issues.map(i => i.number), [1,2])
    assert.throws(() => f.run('save', approved))
    assert.throws(() => close())
    assert.deepEqual(writes,[])
  })
}
for (const [label,path,corrupt] of [
  ['failed branch listing',branches,() => { throw Error('unavailable') }],
  ['malformed pages',branches,() => [[{name:'main'}]]],
  ['failed tree read',treePath,() => { throw Error('unavailable') }],
  ['wrong commit',commitPath(head('next').sha),row => ({...row,sha:blobSha})],
  ['wrong tree',treePath,row => ({...row,sha:blobSha})],
  ['truncated tree',treePath,row => ({...row,truncated:true})],
  ['wrong blob',blobPath,row => ({...row,sha:treeSha})],
  ['bad base64',blobPath,row => ({...row,content:row.content + '_'})],
  ['wrong blob size',blobPath,row => ({...row,size:row.size + 1})],
  ['moved live ref',refPath('next'),row => ({...row,object:{...row.object,sha:treeSha}})]
]) {
  test('preview only with ' + label, t => {
    const {f,input,writes} = closure(t)
    const approved = selection(f.run())
    const api = (name,pages,write) => {
      if (write) writes.push(name)
      const row = f.api(name,pages)
      return name === path ? corrupt(row) : row
    }
    const p = f.run('preview',undefined,undefined,api)
    assert.equal(p.integration,null)
    assert.equal(p.issues.length,2)
    assert.throws(() => f.run('save',approved,undefined,api))
    assert.throws(() => f.run('close',input,undefined,api))
    assert.deepEqual(writes,[])
  })
}
test('save rejects stale tracking and ancestry outside the verified tip', t => {
  const f = fixture(t)
  checkout(f)
  const approved = selection(f.run())
  const original = f.git('rev-parse','HEAD')
  f.git('commit','--allow-empty','-qm','integration advanced')
  const advanced = f.git('rev-parse','HEAD')
  f.git('reset','--hard',original)
  f.git('update-ref','refs/remotes/origin/next',advanced)
  assert.throws(() => f.run('save',approved), /tracking/i)
  setHead(f,'next',advanced)
  assert.throws(() => f.run('save',selection(f.run())))
  assert.equal(fs.readFileSync(join(f.cwd,'docs/later.md'),'utf8'),'original note')
})
test('save rechecks evidence before append and leaves no lock', t => {
  const f = fixture(t)
  checkout(f)
  const approved = selection(f.run())
  let reads = 0
  const api = (path,pages) => {
    if (path === branches && ++reads === 3) setHead(f,'dev',approved.integration.sha)
    return f.api(path,pages)
  }
  assert.throws(() => f.run('save',approved,undefined,api), /integration/i)
  assert.equal(fs.existsSync(join(f.cwd,'docs/.inbox.lock')),false)
  assert.equal(fs.readFileSync(join(f.cwd,'docs/later.md'),'utf8'),'original note')
})
test('a same-SHA rename expires approval and an old receipt can be re-previewed', t => {
  const {f,sha,writes,close} = closure(t)
  const before = close()
  setHead(f,'dev',sha)
  const after = close()
  assert.deepEqual(after.integration,{branch:'dev',sha})
  assert.deepEqual(after.eligible,[1,2])
  assert.notEqual(after.token,before.token)
  assert.throws(() => close(before.token), /Confirmation expired/)
  assert.deepEqual(writes,[])
  assert.deepEqual(close(after.token).closed,[1,2])
})
test('a rename between writes stops the batch', t => {
  const {f,sha,input,writes,close} = closure(t)
  const result = f.run('close',input,close().token,(path,pages,write) => {
    const row = f.api(path,pages)
    if (write) {
      writes.push(row.number)
      row.state = 'closed'
      setHead(f,'dev',sha)
    }
    return row
  })
  assert.deepEqual(result.closed,[1])
  assert.deepEqual(result.failed,[2])
  assert.deepEqual(result.remaining,[2])
  assert.deepEqual(writes,[1])
})
test('skill shows the verified pair at each approval and reuses old receipts', () => {
  const guide = fs.readFileSync(skill,'utf8')
  for (const phrase of ['preview-only','verified branch and SHA','Copy name, repoId, backlog and integration','Existing receipts','fresh closure preview']) {
    assert.ok(guide.includes(phrase),phrase)
  }
})
test('a second head appearing during the final declaration read blocks closure', t => {
  const {f,input,writes,close} = closure(t)
  let comments = 0
  const result = f.run('close', input, close().token, (path,pages,write) => {
    if (write) writes.push(path)
    const value = f.api(path,pages)
    if (path === base + '/issues/1/comments?per_page=100') comments++
    if (path === blobPath && comments === 2) {
      f.rows.get(branches).push([{name:'dev',commit:{sha:treeSha}}])
    }
    return value
  })
  assert.deepEqual(writes,[])
  assert.deepEqual(result.failed,[1])
  assert.deepEqual(result.remaining,[1,2])
})
