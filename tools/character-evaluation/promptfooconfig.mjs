import '../../scripts/ts-alias-hooks.mjs';
const { controls, controlCaseId } = await import('./evaluate.ts');
const { cases } = await import('./fixtures.ts');
const { readCapture, variants } = await import('./plan.ts');

const assertions = [{ type: 'javascript', value: 'file://assert.mjs' }];
const captureFilename = process.env.CEDRUS_CHARACTER_EVAL_CAPTURE;
const capture = captureFilename ? readCapture(captureFilename) : undefined;

const config = {
  description: capture
    ? `Compendium paired replay for ${capture.settings.provider}/${capture.settings.model} (${capture.fixtureHash})`
    : 'Compendium validation controls with expected pass and fail results',
  prompts: ['{{caseId}}'],
  providers: capture
    ? variants.map(variant => ({
      id: 'file://replay.mjs',
      label: `${variant} ${capture.promptHashes[variant]}`,
      config: { outputs: capture.outputs[variant] },
    }))
    : ['echo'],
  defaultTest: { assert: assertions },
  tests: capture
    ? cases.map(fixture => ({ description: fixture.id, vars: { caseId: fixture.id } }))
    : controls.map(control => ({
      description: control.label,
      vars: { caseId: controlCaseId, expectedFailure: control.fails ?? '' },
      providerOutput: control.output,
    })),
};

export default config;
