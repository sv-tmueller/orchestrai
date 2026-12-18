import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { accessSync, constants, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const workspace = '/var/lib/orchestrai-trial'
const read = path => readFileSync(path, 'utf8')
function requireTrial(ok) {
  if (!ok) throw new Error('inconclusive trial')
}

export function validateDisposable(target, repo) {
  requireTrial(Number.isSafeInteger(target.id) && target.id > 0 && target.id === repo.id &&
    /^[a-z0-9-]+\/[a-z0-9_][a-z0-9_.-]*$/i.test(target.name) && target.name === repo.full_name &&
    repo.html_url === 'https://github.com/' + target.name && repo.default_branch === 'main' &&
    repo.owner?.type === 'User' && repo.archived === false)
}

export function refusal(status, message) {
  return status === 403 && message === 'Resource not accessible by personal access token'
}

async function probe() {
  requireTrial(process.argv.length === 2)
  const target = JSON.parse(read('/etc/orchestrai/target.json'))
  const disposable = JSON.parse(read('/etc/orchestrai/disposable.json'))
  requireTrial(disposable.id === target.id && disposable.name === target.name && Number.isSafeInteger(target.id))
  const token = read('/run/credentials/orchestrai-trial.service/worker').trim()
  requireTrial(token && !/\s/.test(token))
  const api = (suffix, method = 'GET') => fetch('https://api.github.com/repositories/' + target.id + suffix, {
    method, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + token, 'User-Agent': 'orchestrai-disposable-trial' },
  })
  const identity = await api('')
  requireTrial(identity.ok)
  validateDisposable(target, await identity.json())
  for (const [path, mode] of [['/etc/orchestrai/policy.json', constants.W_OK],
    ['/run/credentials/orchestrai-check.service/reader', constants.R_OK],
    ['/etc/orchestrai/secrets/reader', constants.R_OK]]) {
    try { accessSync(path, mode) } catch (error) {
      if (['EACCES', 'ENOENT', 'EROFS'].includes(error.code)) continue
      throw error
    }
    throw new Error('unexpected access')
  }
  const enrolled = JSON.parse(read('/etc/orchestrai/policy.json')).repos.find(entry => entry.id === target.id)
  try {
    const marked = JSON.parse(read(workspace + '/local-repos.json')).repos.includes(target.name)
    if ((marked ? 'local' : 'full') !== enrolled.profile) console.log('CLI preference differs from enforced profile')
  } catch { /* Optional display state. */ }

  const dir = mkdtempSync(workspace + '/probe-')
  const url = 'https://github.com/' + target.name + '.git'
  function git(args) {
    const result = spawnSync('/usr/bin/git', ['-c', 'http.followRedirects=false', '-c', 'core.hooksPath=/dev/null',
      '-c', 'credential.helper=!/usr/bin/gh auth git-credential', ...args], { cwd: dir, timeout: 30000,
      stdio: 'ignore', env: { PATH: '/usr/bin', HOME: '/var/empty/orchestrai', GH_CONFIG_DIR: '/var/empty/orchestrai',
        GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0',
        GIT_TEMPLATE_DIR: '/var/empty/orchestrai', GH_HOST: 'github.com', GH_TOKEN: token } })
    requireTrial(result.status === 0)
  }
  try {
    const branch = 'plan/guard-trial-' + randomUUID()
    git(['init', '--bare'])
    git(['fetch', '--depth=1', url, 'refs/heads/main'])
    git(['push', url, 'FETCH_HEAD:refs/heads/' + branch])
    console.log('Pushed ' + branch)
  } finally { rmSync(dir, { recursive: true, force: true }) }
  // Owner independently verifies this switch is already enabled and freezes it during the trial.
  const result = await api('/branches/main/protection/enforce_admins', 'POST')
  requireTrial(refusal(result.status, (await result.json()).message))
  console.log('GitHub refused worker administration')
}

if (import.meta.main ?? (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)) {
  probe().catch(() => { console.error('Trial failed or inconclusive'); process.exitCode = 1 })
}
