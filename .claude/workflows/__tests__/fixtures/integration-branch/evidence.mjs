export const sha = 'a'.repeat(40)
export const head = branch => ({ ref: 'refs/heads/' + branch, sha })
export const declaration = branch => '## Local flow\n\n- Flow: local\n- Integration branch: ' + branch + '\n'
export const agents = (contents, mode = '100644') => ({
  mode,
  bytes: Buffer.from(contents)
})

export const rejectedEvidence = [
  ['no candidate', [], agents(declaration('next'))],
  ['duplicate candidate', [head('next'), head('next')], agents(declaration('next'))],
  ['both candidates at the same SHA', [head('next'), head('dev')], agents(declaration('next'))],
  ['wrong ref namespace', [{ ref: 'refs/tags/next', sha }], agents(declaration('next'))],
  ['invalid SHA', [{ ...head('next'), sha: 'a'.repeat(39) }], agents(declaration('next'))],
  ['missing instructions', [head('next')], undefined],
  ['symlink', [head('next')], agents(declaration('next'), '120000')],
  ['invalid UTF-8', [head('next')], agents(Buffer.concat([Buffer.from(declaration('next')), Buffer.from([255])]))],
  ['missing section', [head('next')], agents('- Flow: local\n- Integration branch: next\n')],
  ['repeated section', [head('next')], agents(declaration('next') + '## Local flow\n')],
  ['missing flow', [head('next')], agents('## Local flow\n- Integration branch: next\n')],
  ['repeated flow', [head('next')], agents(declaration('next') + '- Flow: local\n')],
  ['unknown flow', [head('next')], agents(declaration('next').replace('Flow: local', 'Flow: hosted'))],
  ['missing branch', [head('next')], agents('## Local flow\n- Flow: local\n')],
  ['repeated branch', [head('next')], agents(declaration('next') + '- Integration branch: next\n')],
  ['mismatched branch', [head('next')], agents(declaration('dev'))],
  ['unknown branch', [head('next')], agents(declaration('trunk'))],
  ['branch in markup', [head('next')], agents(declaration('`next`'))],
  ['example outside the section', [head('next')], agents('## Local flow\n## Example\n- Flow: local\n- Integration branch: next\n')],
  ['section inside a fence', [head('next')], agents('```md\n' + declaration('next') + '```\n')],
  ['bullets inside a fence', [head('next')], agents('## Local flow\n~~~md\n- Flow: local\n- Integration branch: next\n~~~\n')]
]
