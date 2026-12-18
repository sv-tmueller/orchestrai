import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'

export function defaultStateDir({ env = process.env, home = homedir() } = {}) {
  const xdg = env.XDG_STATE_HOME
  const root = typeof xdg === 'string' && isAbsolute(xdg) ? xdg : join(home, '.local', 'state')
  return join(root, 'orchestrai')
}

// A missing file is null. Any other failure throws, and the memory treats it as a miss.
function readFileOrNull(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
}

export function nodeStateLocal() {
  return {
    read: readFileOrNull,
    withLock(path, update) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
      mkdirSync(path, { mode: 0o700 })
      try {
        return update()
      } finally {
        rmSync(path, { recursive: true })
      }
    },
    // The folder is private to the owner. A temp file and a rename keep a
    // reader from ever seeing half a file.
    write: (path, content) => {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
      const temp = `${path}.${process.pid}.tmp`
      try {
        writeFileSync(temp, content, { mode: 0o600 })
        renameSync(temp, path)
      } catch (err) {
        rmSync(temp, { force: true })
        throw err
      }
    },
  }
}

export function machineState() {
  return { local: nodeStateLocal(), stateDir: defaultStateDir() }
}

export function readLocalRepos({ local, stateDir }) {
  const raw = local.read(join(stateDir, 'local-repos.json'))
  if (raw === null) return new Set()
  const { repos } = JSON.parse(raw)
  if (!Array.isArray(repos) || !repos.every(validRepoName)) throw new Error('invalid local-repos.json')
  return new Set(repos.map(name => name.toLowerCase()))
}

function validRepoName(name) {
  return typeof name === 'string' && /^[a-z0-9_][a-z0-9_.-]*\/[a-z0-9_][a-z0-9_.-]*$/i.test(name)
}

export function localProfiles(state) {
  try {
    return state ? readLocalRepos(state) : new Set()
  } catch {
    return new Set()
  }
}

export function addLocalRepo(state, name) {
  if (!state || !validRepoName(name)) throw new Error('invalid local mark target')
  const path = join(state.stateDir, 'local-repos.json')
  const update = () => {
    const repos = readLocalRepos(state)
    const key = name.toLowerCase()
    if (repos.has(key)) throw new Error('local mark changed since preview')
    repos.add(key)
    state.local.write(path, JSON.stringify({ repos: [...repos].sort() }) + '\n')
  }
  if (state.local.withLock) state.local.withLock(path + '.lock', update)
  else update()
}
