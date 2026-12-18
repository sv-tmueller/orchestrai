import { decide } from './decide.mjs'
import { evaluate, gatherFacts, guarded } from '../skills/tm-repo-guard/repo-guard.mjs'

const validId = id => Number.isSafeInteger(id) && id > 0
const validName = name => typeof name === 'string' &&
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\/[a-z0-9_][a-z0-9_.-]*$/i.test(name)
const exactKeys = (value, keys) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))

export function parsePolicy(text) {
  if (typeof text !== 'string') throw new Error('missing guard policy')
  const policy = JSON.parse(text)
  if (!exactKeys(policy, ['repos']) || !Array.isArray(policy.repos)) throw new Error('invalid guard policy')
  const ids = new Map()
  const names = new Map()
  for (const entry of policy.repos) {
    if (!exactKeys(entry, ['id', 'name', 'profile']) || !validId(entry.id) ||
        !validName(entry.name) || !['local', 'full'].includes(entry.profile)) throw new Error('invalid policy entry')
    const name = entry.name.toLowerCase()
    if (ids.has(entry.id) || names.has(name)) throw new Error('duplicate enrollment')
    Object.freeze(entry)
    ids.set(entry.id, entry)
    names.set(name, entry)
  }

  // JSON.parse keeps the last duplicate. No valid key or value contains a colon,
  // so every extra colon marks a field lost during parsing.
  if (text.split(':').length - 1 !== 1 + ids.size * 3) throw new Error('duplicate policy field')

  return info => {
    if (!validId(info?.id) || !validName(info.full_name) || typeof info.archived !== 'boolean' ||
        !['Organization', 'User'].includes(info.owner?.type) ||
        info.owner.login?.toLowerCase() !== info.full_name.split('/')[0].toLowerCase()) {
      throw new Error('unverified repository identity')
    }
    const byId = ids.get(info.id)
    const byName = names.get(info.full_name.toLowerCase())
    if (byId !== byName || (byId && (info.archived || info.owner.type !== 'User'))) {
      throw new Error('repository does not match enrollment')
    }
    return byId ?? null
  }
}

function read(call, endpoint) {
  const res = call(['api', endpoint])
  if (res.code !== 0) throw new Error('trusted read failed: ' + endpoint)
  return JSON.parse(res.stdout)
}

function validBranch(name) {
  return typeof name === 'string' && name.length > 0 && !name.startsWith('-') && !name.endsWith('.') &&
    !/[\x00-\x20\x7f~^:?*\[\\]/.test(name) && !name.includes('..') && !name.includes('@{') &&
    name.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock'))
}

// run belongs to the launcher. It must pin the GitHub host and reader credentials.
export function openGuardSession({ policyText, expectedRepo, run }) {
  const lookup = parsePolicy(policyText)
  if (!validId(expectedRepo?.id) || !validName(expectedRepo.name)) throw new Error('missing trusted target')
  const call = guarded(run)
  const info = read(call, 'repos/' + expectedRepo.name)
  const entry = lookup(info)
  const repo = info.full_name
  if (info.id !== expectedRepo.id || repo.toLowerCase() !== expectedRepo.name.toLowerCase() ||
      info.html_url?.toLowerCase() !== 'https://github.com/' + repo.toLowerCase() || !validBranch(info.default_branch)) {
    throw new Error('unverified workspace target')
  }
  let repoClass = info.owner.type === 'Organization' ? 'organization' : 'personal-not-set-up'
  if (entry) {
    if (read(call, 'user')?.login?.toLowerCase() !== info.owner.login.toLowerCase()) throw new Error('unverified personal owner')
    if (entry.profile === 'full' && [info.allow_auto_merge, info.allow_squash_merge].some(v => typeof v !== 'boolean')) {
      throw new Error('incomplete merge settings')
    }
    const settings = gatherFacts(call, info, repo, { local: entry.profile === 'local', verified: true })
    if (settings.protection.kind !== 'present') throw new Error('cannot verify branch protection')
    if (evaluate(settings).state === 'set up') repoClass = 'personal-set-up'
  }
  const facts = { repoClass, repo, defaultBranch: info.default_branch, enforceList: entry ? [repo] : [] }
  const profile = entry?.profile ?? null
  return Object.freeze({
    repo, profile,
    compareMark(marked) {
      const preference = marked ? 'local' : 'full'
      return entry && preference !== profile ? `CLI mark selects ${preference}; policy requires ${profile}` : null
    },
    decide(request) {
      return decide({ tool: request?.tool, input: request?.input }, facts)
    },
  })
}
