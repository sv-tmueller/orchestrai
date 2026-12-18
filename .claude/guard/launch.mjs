import { spawnSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { openGuardSession } from './policy.mjs'

export function checkStartup({ policyText, expectedRepo, run }) {
  const session = openGuardSession({ policyText, expectedRepo, run })
  const edit = session.decide({ tool: 'Edit', input: { file_path: 'trial.txt' } })
  const push = session.decide({ tool: 'Bash', input: { command: 'git push origin HEAD:main' } })
  if (!session.profile || !edit.enforced || edit.decision !== 'allow' || push.decision !== 'deny') {
    throw new Error('startup refused')
  }
  return session.profile
}

export function readerRunner(credential, spawn = spawnSync) {
  const token = credential.trim()
  if (!token || /\s/.test(token)) throw new Error('invalid reader credential')
  return args => {
    const result = spawn('/usr/bin/gh', args, {
      cwd: '/', encoding: 'utf8', timeout: 20000, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { HOME: '/var/empty/orchestrai', GH_CONFIG_DIR: '/var/empty/orchestrai', PATH: '/usr/bin',
        GH_HOST: 'github.com', GH_TOKEN: token, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' },
    })
    return { code: result.error ? 1 : result.status ?? 1, stdout: result.stdout ?? '', stderr: '' }
  }
}

if (import.meta.main ?? (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)) {
  try {
    if (process.argv.length !== 2) throw new Error()
    checkStartup({
      policyText: readFileSync('/etc/orchestrai/policy.json', 'utf8'),
      expectedRepo: JSON.parse(readFileSync('/etc/orchestrai/target.json', 'utf8')),
      run: readerRunner(readFileSync('/run/credentials/orchestrai-check.service/reader', 'utf8')),
    })
  } catch {
    console.error('Guard startup refused')
    process.exitCode = 1
  }
}
