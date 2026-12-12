import '../../scripts/ts-alias-hooks.mjs';
const { evaluateProposal, checkNames } = await import('./evaluate.ts');
const { cases } = await import('./fixtures.ts');

export default function assertProposal(output, context) {
  const fixture = cases.find(entry => entry.id === context.vars.caseId);
  if (!fixture) throw new Error('Unknown evaluation case.');
  const results = evaluateProposal(output, fixture);
  const expectedFailure = context.vars.expectedFailure;
  const namedScores = {};
  const failures = [];
  for (const name of checkNames) {
    const expected = name === expectedFailure ? 'fail'
      : expectedFailure === 'schema' ? 'skipped' : 'pass';
    const result = results[name];
    const matched = result.status === expected;
    namedScores[name] = Number(matched);
    if (!matched) failures.push(`${name}: expected ${expected}, got ${result.status}. ${result.issues.join(' ')}`);
  }
  const pass = failures.length === 0;
  const detected = expectedFailure && results[expectedFailure].issues.join(' ');
  return {
    pass,
    score: Number(pass),
    reason: pass ? detected || 'All product checks passed.' : failures.join('\n'),
    namedScores,
  };
}
