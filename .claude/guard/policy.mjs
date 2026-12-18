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
