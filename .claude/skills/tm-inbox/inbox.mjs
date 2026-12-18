import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseGitHubRemote } from '../../guard/repo-class.mjs'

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
  function discussion(row) {
    requireThat(numberOK(row.number) && numberOK(row.id) && row.repository_url === 'https://api.github.com/' + base &&
      !row.pull_request && row.state === 'open' && typeof row.title === 'string' && typeof row.updated_at === 'string', 'Unexpected issue identity or revision')
    const comments = api(base + '/issues/' + row.number + '/comments?per_page=100', true)
    requireThat(comments.length === row.comments && new Set(comments.map(c => c.id)).size === comments.length &&
      comments.every(c => numberOK(c.id) && typeof c.updated_at === 'string' && typeof c.body === 'string'), 'Incomplete comments')
    return {number:row.number,title:row.title,body:row.body,comments,digest:digest([repo.id,name,row.id,row.number,row.title,row.body,row.updated_at,comments])}
  }
  requireThat(command === 'preview', 'Unknown command')
  const issues = api(base + '/issues?state=open&per_page=100', true).filter(row => !row.pull_request).map(discussion)
  requireThat(new Set(issues.map(i => i.number)).size === issues.length, 'Inconsistent issue pages')
  return {repoId:repo.id,name,issues}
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
