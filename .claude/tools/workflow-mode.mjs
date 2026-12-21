import { resolveGitWorkflow } from './integration-branch.mjs'

try {
  console.log(JSON.stringify(resolveGitWorkflow(process.cwd())))
} catch (error) {
  console.error('workflow mode: ' + error.message)
  process.exitCode = 1
}
