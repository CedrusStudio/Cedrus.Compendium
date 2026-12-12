import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { characterGenerationInstructions } from '@/domain/ai-character-generation/characterGenerationInstructions';
import { openAiCharacterProposalResponseFormat } from '@/infrastructure/ai-character-generation/openAiCharacterProposalResponseFormat';
import { cases, requirementIndex } from './fixtures';

const digest = (value: string) => 'sha256:' + createHash('sha256').update(value, 'utf8').digest('hex');
export const variants = ['baseline', 'candidate'] as const;
const amendment = readFileSync(new URL('./candidate-amendment.txt', import.meta.url), 'utf8').trim();
const instructions = {
  baseline: characterGenerationInstructions,
  candidate: `${characterGenerationInstructions}\n\n${amendment}`,
};

export function buildPlan()
{
  if (amendment.length === 0) throw new Error('Candidate amendment is empty.');
  return {
    fixtureHash: digest(JSON.stringify({ cases, requirements: [...requirementIndex] })),
    promptHashes: { baseline: digest(instructions.baseline), candidate: digest(instructions.candidate) },
    responseFormat: openAiCharacterProposalResponseFormat,
    cases: cases.map(({ id, context }) => ({
      id,
      requests: Object.fromEntries(variants.map(variant => {
        const input = [
          { role: 'system', content: instructions[variant] },
          { role: 'user', content: JSON.stringify(context) },
        ];
        return [variant, { requestHash: digest(JSON.stringify({ input, responseFormat: openAiCharacterProposalResponseFormat })), input }];
      })),
    })),
  };
}

const captureSchema = z.strictObject({
  fixtureHash: z.string(),
  settings: z.strictObject({
    provider: z.string().trim().min(1),
    model: z.string().trim().min(1),
    parameters: z.record(z.string(), z.json()),
  }),
  responses: z.array(z.strictObject({
    caseId: z.string(),
    variant: z.enum(variants),
    requestHash: z.string(),
    output: z.string(),
  })),
});

export function readCapture(filename: string)
{
  const capture = captureSchema.parse(JSON.parse(readFileSync(filename, 'utf8')));
  const plan = buildPlan();
  if (capture.fixtureHash !== plan.fixtureHash) throw new Error('Capture fixture hash differs from the current plan.');
  const planned = new Map<string, string>(plan.cases.flatMap(entry =>
    variants.map(variant => [`${entry.id}:${variant}`, entry.requests[variant].requestHash] as const),
  ));
  const outputs: Record<typeof variants[number], Record<string, string>> = { baseline: {}, candidate: {} };
  for (const response of capture.responses) {
    const key = `${response.caseId}:${response.variant}`;
    const expectedHash = planned.get(key);
    if (!expectedHash || expectedHash !== response.requestHash) {
      throw new Error(`Unexpected, repeated or changed request in capture: ${key}`);
    }
    planned.delete(key);
    outputs[response.variant][response.caseId] = response.output;
  }
  if (planned.size > 0) throw new Error(`Missing response(s): ${[...planned.keys()].join(', ')}`);
  return { settings: capture.settings, promptHashes: plan.promptHashes, fixtureHash: plan.fixtureHash, outputs };
}
