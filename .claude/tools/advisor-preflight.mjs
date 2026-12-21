import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { commonDir } from './milestone.mjs'

function sessions(cwd) {
  const dir = join(commonDir(cwd), 'orchestrai', 'milestones')
  try {
    return readdirSync(dir).sort()
  } catch (error) {
    if (error.code === 'ENOENT' && error.path === dir) return []
    throw new Error('cannot read ' + dir + ': ' + error.message)
  }
}

export function preflight(cwd, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new Error('expected the 40-hex integration commit')
  return {
    sessions: sessions(cwd),
    legacy: { staleRecords: [], reviewedUnmerged: [], unmergedBranches: [] }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('expected one integration commit')
    console.log(JSON.stringify(preflight(process.cwd(), process.argv[2])))
  } catch (error) {
    console.error('advisor-preflight: ' + error.message)
    process.exitCode = 1
  }
}
