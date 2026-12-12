import assert from 'node:assert/strict';
import { buildPlan, variants } from './plan';
import { cases } from './fixtures';
import { checkNames, controlCaseId, controls, evaluateProposal } from './evaluate';

const mode = process.argv[2];
if (mode === 'plan') {
  console.log(JSON.stringify(buildPlan(), null, 2));
} else if (mode === 'self-check') {
  const fixture = cases.find(entry => entry.id === controlCaseId);
  assert(fixture);
  for (const control of controls) {
    const results = evaluateProposal(control.output, fixture);
    for (const name of checkNames) {
      const expected = name === control.fails ? 'fail' : control.fails === 'schema' ? 'skipped' : 'pass';
      assert.equal(results[name].status, expected, `${control.label} / ${name}: ${results[name].issues.join(' ')}`);
    }
    console.log(`PASS ${control.label}`);
  }
  const plan = buildPlan();
  assert.equal(new Set(plan.cases.map(entry => entry.id)).size, 12);
  for (const entry of plan.cases) {
    const [baseline, candidate] = variants.map(variant => entry.requests[variant]);
    assert.deepEqual(baseline.input[1], candidate.input[1], entry.id);
    assert.notEqual(baseline.requestHash, candidate.requestHash, entry.id);
  }
  assert.deepEqual(plan, buildPlan());
  console.log(`PASS ${plan.cases.length} paired briefs (${plan.fixtureHash})`);
} else {
  throw new Error('Use self-check or plan.');
}
