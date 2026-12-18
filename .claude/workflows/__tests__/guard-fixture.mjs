export const entry = { id: 42, name: 'octo/game', profile: 'local' }
export const policyText = JSON.stringify({ repos: [entry] })
export const info = { id: 42, full_name: 'Octo/Game', owner: { login: 'Octo', type: 'User' }, archived: false }

export const repository = { ...info, html_url: 'https://github.com/Octo/Game', default_branch: 'main',
  private: false, allow_auto_merge: false, allow_squash_merge: true }
export const protection = { required_status_checks: null, required_pull_request_reviews: {
  required_approving_review_count: 0, require_code_owner_reviews: false, require_last_push_approval: false },
  allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false }, enforce_admins: { enabled: true } }
export const expectedRepo = { id: 42, name: 'octo/game' }
export function runner(overrides = {}) {
  const answers = { 'repos/octo/game': repository, user: { login: 'Octo' },
    'repos/Octo/Game/branches/main/protection': protection, pr: [],
    'repos/Octo/Game/git/trees/main?recursive=1': { tree: [], truncated: false },
    'repos/Octo/Game/labels?per_page=100': [[]], ...overrides }
  return args => {
    const key = args[0] === 'pr' ? 'pr' : args.at(-1)
    if (!Object.hasOwn(answers, key)) throw new Error('unexpected read ' + key)
    return { code: answers[key] === null ? 1 : 0, stdout: JSON.stringify(answers[key]), stderr: 'read denied' }
  }
}

