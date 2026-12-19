import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseGitHubRemote } from '../../guard/repo-class.mjs'

import { resolveIntegration } from '../../tools/integration-branch.mjs'

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
function requireThat(ok, message) {
  if (!ok) throw new Error(message)
}
const numberOK = n => Number.isSafeInteger(n) && n > 0
function gh(path, pages, write) {
  const args = ['api', '--hostname', 'github.com']
  if (pages) args.push('--paginate', '--slurp')
  if (write) args.push('-X', 'PATCH', '-f', 'state=closed', '-f', 'state_reason=not_planned')
  const result = JSON.parse(execFileSync('gh', [...args, path], { encoding:'utf8', maxBuffer:64*1024*1024, stdio:['ignore','pipe','pipe'] }))
  if (!pages) return result
  requireThat(Array.isArray(result) && result.every(Array.isArray), 'Incomplete pages')
  return result.flat()
}
const shaOK = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && /[^0]/.test(value)
const sameIntegration = (a, b) => a?.branch === b.branch && a?.sha === b.sha
const branchNameOK = name => typeof name === 'string' && name !== '@' && !name.endsWith('.') &&
  !/[\x00-\x20\x7f~^:?*\[\\]|\.\.|@\{/.test(name) &&
  name.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock'))

function integrationHeads(api, base) {
  const rows = api(base + '/branches?per_page=100', true)
  requireThat(Array.isArray(rows) && rows.every(row => branchNameOK(row?.name) && shaOK(row.commit?.sha)) &&
    new Set(rows.map(row => row.name)).size === rows.length, 'Invalid integration branch listing')
  return rows.filter(row => row.name === 'next' || row.name === 'dev')
    .map(row => ({ref:'refs/heads/' + row.name,sha:row.commit.sha}))
}

export function readIntegration(api, base) {
  const integration = resolveIntegration(integrationHeads(api, base), sha => {
    const commit = api(base + '/git/commits/' + sha)
    requireThat(commit?.sha === sha && shaOK(commit.tree?.sha), 'Invalid integration commit')
    const tree = api(base + '/git/trees/' + commit.tree.sha)
    requireThat(tree?.sha === commit.tree.sha && tree.truncated === false && Array.isArray(tree.tree) &&
      tree.tree.every(entry => typeof entry?.path === 'string' && entry.path && !entry.path.includes('/')),
      'Incomplete integration tree')
    const entries = tree.tree.filter(entry => entry.path === 'AGENTS.md')
    requireThat(entries.length === 1, 'Expected one root AGENTS.md')
    const [{mode,type,sha:blobSha,size}] = entries
    requireThat((mode === '100644' || mode === '100755') && type === 'blob' &&
      shaOK(blobSha) && Number.isSafeInteger(size) && size >= 0, 'Invalid root AGENTS.md entry')
    const blob = api(base + '/git/blobs/' + blobSha)
    requireThat(blob?.sha === blobSha && blob.size === size && blob.encoding === 'base64' &&
      typeof blob.content === 'string', 'Invalid AGENTS.md blob')
    const content = blob.content.replace(/[\r\n]/g, '')
    const bytes = Buffer.from(content,'base64')
    requireThat(bytes.length === size && bytes.toString('base64') === content, 'Invalid AGENTS.md blob bytes')
    return {mode,bytes}
  })
  const heads = integrationHeads(api, base)
  requireThat(heads.length === 1 && heads[0].ref === 'refs/heads/' + integration.branch &&
    heads[0].sha === integration.sha, 'Integration heads changed during verification')
  const live = api(base + '/git/ref/heads/' + integration.branch)
  requireThat(live?.ref === 'refs/heads/' + integration.branch && live.object?.type === 'commit' &&
    live.object.sha === integration.sha, 'Integration head changed during verification')
  return integration
}

export function inbox(command, input, confirm, {cwd = process.cwd(), api = gh} = {}) {
  const git = (...args) => execFileSync('git', args, {cwd, encoding:'utf8'}).trimEnd()
  const destinations = [[], ['--push']].flatMap(flags => {
    const urls = git('remote','get-url',...flags,'--all','origin').split('\n')
    requireThat(urls.length === 1, 'Expected one origin destination')
    return urls.map(url => {
      const parsed = parseGitHubRemote(url)
      requireThat(parsed?.owner, 'Expected GitHub origin')
      return parsed.owner + '/' + parsed.repo
    })
  })
  const name = destinations[0]
  requireThat(name === destinations[1], 'Conflicting origin destinations')
  const base = 'repos/' + name
  const user = api('user')
  const repo = api(base)
  requireThat(repo.full_name === name && numberOK(repo.id) && repo.archived === false &&
    repo.owner?.type === 'User' && numberOK(user.id) && user.id === repo.owner.id &&
    user.login === repo.owner.login && name.split('/')[0] === user.login, 'Expected owned canonical repository')
  function freshIntegration() {
    const current = api(base)
    const account = api('user')
    requireThat(current?.id === repo.id && current.full_name === name && current.archived === false &&
      current.owner?.type === 'User' && current.owner.id === user.id && current.owner.login === user.login &&
      account?.id === user.id && account.login === user.login, 'Repository identity changed')
    return readIntegration(api, base)
  }
  function discussion(row) {
    requireThat(numberOK(row.number) && numberOK(row.id) && row.repository_url === 'https://api.github.com/' + base &&
      !row.pull_request && row.state === 'open' && (row.body === null || typeof row.body === 'string') &&
      typeof row.title === 'string' && typeof row.updated_at === 'string', 'Unexpected issue identity or revision')
    const comments = api(base + '/issues/' + row.number + '/comments?per_page=100', true)
    requireThat(comments.length === row.comments && new Set(comments.map(c => c.id)).size === comments.length &&
      comments.every(c => numberOK(c.id) && typeof c.updated_at === 'string' && typeof c.body === 'string'), 'Incomplete comments')
    return {number:row.number,title:row.title,body:row.body,comments,digest:digest([repo.id,name,row.id,row.number,row.title,row.body,row.updated_at,comments])}
  }
  if (command === 'close') {
    requireThat(input?.name === name && input.repoId === repo.id && Array.isArray(input.items), 'Unexpected closure selection')
    const numbers = input.items.map(item => item.number)
    requireThat(numbers.every(numberOK) && new Set(numbers).size === numbers.length, 'Invalid issue numbers')
    function evidence() {
      const integration = freshIntegration()
      const file = api(base + '/contents/docs/later.md?ref=' + integration.sha)
      requireThat(file.type === 'file' && file.path === 'docs/later.md' && !file.target && file.encoding === 'base64' && typeof file.content === 'string', 'Missing remote backlog')
      return {integration, lines:Buffer.from(file.content,'base64').toString('utf8').split(/\r?\n/)}
    }
    function status(item, remote, beforeWrite = false) {
      const path = base + '/issues/' + item.number
      const row = api(path)
      requireThat(row.number === item.number && row.repository_url === 'https://api.github.com/' + base, 'Wrong issue identity')
      if (row.pull_request) return 'held'
      if (row.state === 'closed') return 'skipped'
      const prefix = '- [#' + item.number + '](https://github.com/' + name + '/issues/' + item.number + ') '
      const eligible = typeof item.line === 'string' && item.line.startsWith(prefix) && item.line.length > prefix.length &&
        remote.lines.includes(item.line) && discussion(row).digest === item.digest
      if (eligible && beforeWrite) {
        // Comment pagination can outlast the issue revision or the integration tip.
        const latest = api(path)
        const fields = ['id','number','repository_url','state','title','body','updated_at','comments']
        requireThat(!latest.pull_request && fields.every(key => latest[key] === row[key]) &&
          sameIntegration(freshIntegration(), remote.integration), 'Evidence changed')
      }
      return eligible ? 'eligible' : 'held'
    }
    const remote = evidence()
    const result = {integration:remote.integration,eligible:[],held:[],skipped:[],closed:[],failed:[],remaining:[]}
    for (const item of input.items) result[status(item,remote)].push(item.number)
    const token = digest([repo.id,name,remote.integration.branch,remote.integration.sha,input.items.map(i => [i.number,i.digest,i.line]),result.eligible,result.skipped])
    if (confirm === undefined) return {...result,token}
    requireThat(confirm === token,'Confirmation expired')
    for (const item of input.items.filter(i => result.eligible.includes(i.number))) {
      try {
        const current = evidence()
        requireThat(sameIntegration(current.integration, remote.integration) && status(item,current,true) === 'eligible','Evidence changed')
        const closed = api(base + '/issues/' + item.number,false,true)
        requireThat(closed.number === item.number && closed.state === 'closed' && !closed.pull_request &&
          closed.repository_url === 'https://api.github.com/' + base,'Unverified closure')
        result.closed.push(item.number)
      } catch {
        result.failed.push(item.number)
        break
      }
    }
    result.remaining = result.eligible.filter(n => !result.closed.includes(n))
    return result
  }
  requireThat(command === 'preview' || command === 'save', 'Unknown command')
  const issues = api(base + '/issues?state=open&per_page=100', true).filter(row => !row.pull_request).map(discussion)
  requireThat(new Set(issues.map(i => i.number)).size === issues.length, 'Inconsistent issue pages')
  const file = join(cwd,'docs','later.md')
  function backlogSnapshot() {
    const dir = fs.lstatSync(join(cwd,'docs'), {throwIfNoEntry:false})
    requireThat(!dir || dir.isDirectory(), 'Expected a real docs directory')
    const stat = fs.lstatSync(file, {throwIfNoEntry:false})
    requireThat(!stat || (stat.isFile() && stat.nlink === 1), 'Expected a regular backlog file')
    const bytes = stat ? fs.readFileSync(file) : Buffer.alloc(0)
    return {text:bytes.toString('utf8'),hash:digest([Boolean(stat),bytes.toString('base64')])}
  }
  const backlog = backlogSnapshot()
  if (command === 'preview') {
    const result = {repoId:repo.id,name,issues,backlog:backlog.hash}
    try {
      return {...result,integration:readIntegration(api, base)}
    } catch (error) {
      return {...result,integration:null,integrationDiagnostic:error.status === undefined ? error.message : 'Integration API request failed'}
    }
  }
  requireThat(input?.name === name && input.repoId === repo.id && input.backlog === backlog.hash, 'Reviewed state changed')
  function verifyCheckout(integration) {
    requireThat(sameIntegration(input.integration, integration), 'Reviewed integration changed')
    requireThat(git('rev-parse','--show-toplevel') === fs.realpathSync(cwd) &&
      /^plan\/inbox(?:[-/][\w.-]+)*$/.test(git('branch','--show-current')), 'Expected dedicated inbox branch')
    const tracking = 'refs/remotes/origin/' + integration.branch
    requireThat(git('rev-parse','--verify',tracking + '^{commit}') === integration.sha, 'Integration tracking ref changed')
    git('merge-base','--is-ancestor',integration.sha,'HEAD')
    requireThat(!git('status','--porcelain','--untracked-files=all'), 'Expected clean checkout')
    return {branch:git('symbolic-ref','HEAD'),sha:git('rev-parse','HEAD')}
  }
  const checkout = verifyCheckout(freshIntegration())
  requireThat(Array.isArray(input.items) && new Set(input.items.map(i => i.number)).size === input.items.length, 'Invalid selection')
  const result = {saved:[],existing:[],held:[]}
  for (const item of input.items) {
    requireThat(numberOK(item.number) && typeof item.summary === 'string' && item.summary.trim() &&
      !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(item.summary), 'Expected a single plain-text summary')
    const issue = issues.find(i => i.number === item.number)
    if (!issue || issue.digest !== item.digest) {
      result.held.push(item.number)
      continue
    }
    const url = 'https://github.com/' + name + '/issues/' + item.number
    const escaped = item.summary.trim().replace(/[!-/:-@\x5b-\x60{-~]/g, c => '\\' + c)
    const line = '- [#' + item.number + '](' + url + ') ' + escaped
    const links = backlog.text.split(/\r?\n/).filter(s => s.toLowerCase().split(url.toLowerCase()).slice(1).some(rest => !/^\d/.test(rest)))
    if (!links.length) result.saved.push({...item,line})
    else if (links.length === 1 && links[0] === line) result.existing.push({...item,line})
    else result.held.push(item.number)
  }
  if (result.saved.length) {
    requireThat(sameIntegration(verifyCheckout(freshIntegration()), checkout), 'Inbox checkout changed')
    fs.mkdirSync(join(cwd,'docs'),{recursive:true})
    const lock = join(cwd,'docs','.inbox.lock')
    const fd = fs.openSync(lock,'wx')
    try {
      requireThat(backlogSnapshot().hash === input.backlog,'Backlog changed during review')
      const prefix = backlog.text && !backlog.text.endsWith('\n') ? '\n' : ''
      fs.appendFileSync(file,prefix + result.saved.map(i => i.line).join('\n') + '\n',
        {flag:fs.constants.O_APPEND | fs.constants.O_NOFOLLOW | fs.constants.O_CREAT | fs.constants.O_WRONLY})
    } finally {
      fs.closeSync(fd)
      fs.unlinkSync(lock)
    }
  }
  return result

}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, flag, confirm, ...extra] = process.argv.slice(2)
    requireThat(command && !extra.length && (flag === undefined || (command === 'close' && flag === '--confirm' && /^[a-f0-9]{64}$/.test(confirm))), 'Unexpected arguments')
    const input = command === 'preview' ? undefined : JSON.parse(fs.readFileSync(0,'utf8'))
    console.log(JSON.stringify(inbox(command, input, confirm)))
  } catch (error) {
    console.error(error.status === undefined ? error.message : 'External command failed')
    process.exitCode = 1
  }
}
