import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const names = ['next', 'dev']
const headRef = branch => 'refs/heads/' + branch
const isSha = value => typeof value === 'string' &&
  /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value) && /[^0]/.test(value)
const regularModes = new Set(['100644', '100755'])
const workflowPrefix = '- OrchestrAI workflow:'

function declarations(text) {
  let sections = 0
  let inSection = false
  let fence
  const flow = []
  const integration = []
  const workflow = []

  for (const line of text.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length &&
          /^\s*$/.test(marker[2])) fence = undefined
      continue
    }
    if (marker && (marker[1][0] === '~' || !marker[2].includes('`'))) {
      fence = marker[1]
      continue
    }
    if (/^ {0,3}#{1,2}(?:[ \t]|$)/.test(line)) {
      inSection = line === '## Local flow'
      if (inSection) sections++
    }
    if (!inSection) continue
    if (line.startsWith('- Flow:')) flow.push(line)
    if (line.startsWith('- Integration branch:')) integration.push(line)
    if (line.startsWith(workflowPrefix)) workflow.push(line)
  }
  return { sections, flow, integration, workflow }
}

function resolveDeclarations(heads, readAgents) {
  if (!Array.isArray(heads) || heads.length !== 1) {
    throw new Error('expected exactly one remote integration head (next or dev)')
  }
  const { ref, sha } = heads[0] ?? {}
  const branch = names.find(name => ref === headRef(name))
  if (!branch || !isSha(sha)) throw new Error('invalid integration head')

  const entry = readAgents(sha)
  if (!entry || !regularModes.has(entry.mode) || !Buffer.isBuffer(entry.bytes)) {
    throw new Error('expected a regular root AGENTS.md at the integration tip')
  }
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(entry.bytes)
  } catch {
    throw new Error('integration AGENTS.md is not valid UTF-8')
  }
  const settings = declarations(text)
  const { sections, flow, integration } = settings
  if (sections !== 1 || flow.length !== 1 || flow[0] !== '- Flow: local' ||
      integration.length !== 1 || integration[0] !== '- Integration branch: ' + branch) {
    throw new Error('integration AGENTS.md must declare local flow and ' + branch + ' once in Local flow')
  }
  return { branch, sha, settings }
}

export function resolveIntegration(heads, readAgents) {
  const { branch, sha } = resolveDeclarations(heads, readAgents)
  return { branch, sha }
}

export function resolveWorkflow(heads, readAgents) {
  const { branch, sha, settings } = resolveDeclarations(heads, readAgents)
  const { workflow } = settings
  if (workflow.length === 0) return { branch, sha, workflow: 'legacy' }
  if (workflow.length !== 1 || workflow[0] !== workflowPrefix + ' autonomous-v1') {
    throw new Error('integration AGENTS.md must declare OrchestrAI workflow as autonomous-v1 once in Local flow')
  }
  return { branch, sha, workflow: 'autonomous-v1' }
}

function resolveGitEvidence(cwd, resolve) {
  const git = (...args) => {
    try {
      return execFileSync('git', args, {
        cwd,
        env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1' },
        stdio: ['ignore', 'pipe', 'pipe']
      })
    } catch {
      throw new Error('git ' + args[0] + ' failed')
    }
  }

  const fetchUrl = git('remote', 'get-url', '--all', 'origin').toString()
  const pushUrl = git('remote', 'get-url', '--push', '--all', 'origin').toString()
  if (!/^[^\r\n]+\n$/.test(fetchUrl) || fetchUrl !== pushUrl) {
    throw new Error('origin must have one matching fetch and push destination')
  }

  const refs = ['main', ...names].map(headRef)
  const listing = git('ls-remote', '--heads', 'origin', ...refs).toString()
  if (listing && !listing.endsWith('\n')) throw new Error('incomplete origin head listing')
  const heads = new Map()
  const rows = listing ? listing.slice(0, -1).split('\n') : []
  for (const line of rows) {
    const [sha, ref, extra] = line.split('\t')
    if (extra !== undefined || !isSha(sha) || !refs.includes(ref) || heads.has(ref)) {
      throw new Error('invalid origin head listing')
    }
    heads.set(ref, sha)
  }

  const verifyTracking = (branch, sha) => {
    const tracking = 'refs/remotes/origin/' + branch
    if (git('rev-parse', '--verify', tracking + '^{commit}').toString().trimEnd() !== sha) {
      throw new Error('origin/' + branch + ' differs from the remote head; fetch again')
    }
  }
  const mainSha = heads.get(headRef('main'))
  if (!mainSha) throw new Error('origin has no main head')
  verifyTracking('main', mainSha)

  const candidates = [...heads].filter(([ref]) => ref !== headRef('main'))
    .map(([ref, sha]) => ({ ref, sha }))
  const resolved = resolve(candidates, sha => {
    const branch = candidates[0].ref.slice('refs/heads/'.length)
    verifyTracking(branch, sha)
    const tree = git('ls-tree', '--full-tree', '-z', sha, '--', 'AGENTS.md').toString()
    const match = /^(100644|100755) blob ([0-9a-f]+)\tAGENTS\.md\0$/.exec(tree)
    if (!match || !isSha(match[2])) return undefined
    return { mode: match[1], bytes: git('cat-file', 'blob', match[2]) }
  })

  return { ...resolved, mainSha }
}

export function resolveGit(cwd) {
  return resolveGitEvidence(cwd, resolveIntegration)
}

export function resolveGitWorkflow(cwd) {
  return resolveGitEvidence(cwd, resolveWorkflow)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(resolveGit(process.cwd())))
  } catch (error) {
    console.error('integration branch: ' + error.message)
    process.exitCode = 1
  }
}
