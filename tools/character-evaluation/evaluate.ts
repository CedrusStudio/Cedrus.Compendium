import { aiCharacterProposalSchema } from '@/domain/ai-character-generation/aiCharacterProposalSchema';
import {
  buildCatalogIdentityIndex,
  normalizeAiProposalIdentifiers,
  type NormalizeAiProposalOptions,
} from '@/domain/ai-character-generation/normalizeAiProposalIdentifiers';
import { reviewAiCharacterProposalCombat } from '@/domain/ai-character-generation/reviewAiCharacterProposalCombat';
import {
  getAiCharacterGenerationAllowedReferences,
  validateAiCharacterProposalForAcceptance,
} from '@/domain/ai-character-generation/validateAiCharacterProposalForAcceptance';
import { validateAiCharacterProposalRequirements } from '@/domain/ai-character-generation/validateAiCharacterProposalRequirements';
import { stripWireNulls } from '@/infrastructure/ai-character-generation/openAiCharacterProposalResponseFormat';
import { cases, passingProposal, requirementIndex } from './fixtures';

export const checkNames = ['schema', 'acceptance', 'requirements', 'combat', 'catalogNormalization'] as const;
export type CheckName = typeof checkNames[number];
type CheckResult = { status: 'pass' | 'fail' | 'skipped'; issues: string[] };
type FixtureCase = typeof cases[number];

const check = (issues: string[]): CheckResult => ({ status: issues.length ? 'fail' : 'pass', issues });
const unableToCheck: CheckResult = { status: 'skipped', issues: ['A valid proposal is required.'] };

function failedSchema(issues: string[]): Record<CheckName, CheckResult>
{
  return {
    schema: check(issues),
    acceptance: unableToCheck,
    requirements: unableToCheck,
    combat: unableToCheck,
    catalogNormalization: unableToCheck,
  };
}

export function evaluateProposal(output: unknown, fixture: FixtureCase): Record<CheckName, CheckResult>
{
  let raw: unknown;
  try {
    raw = typeof output === 'string' ? JSON.parse(output) : structuredClone(output);
  } catch {
    return failedSchema(['The response is not valid JSON.']);
  }
  const wireProposal = stripWireNulls(raw);
  const warningProbe = wireProposal && typeof wireProposal === 'object'
    && 'warnings' in wireProposal && Array.isArray(wireProposal.warnings) && wireProposal.warnings.length > 0
    ? { ...structuredClone(wireProposal), warnings: [] }
    : undefined;
  const { context, catalogEntries } = fixture;
  const normalizationOptions: NormalizeAiProposalOptions = {
    ...context.request.constraints,
    catalog: buildCatalogIdentityIndex(context.allowedCatalog.entries),
  };
  const result = aiCharacterProposalSchema.safeParse(normalizeAiProposalIdentifiers(wireProposal, normalizationOptions));
  if (!result.success) {
    return failedSchema(result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`));
  }
  const proposal = result.data;
  return {
    schema: check([]),
    acceptance: check(validateAiCharacterProposalForAcceptance(
      proposal,
      getAiCharacterGenerationAllowedReferences(context.references, catalogEntries),
      { allowCustomAbilities: context.request.constraints.allowCustomAbilities },
    )),
    requirements: check(validateAiCharacterProposalRequirements(proposal, requirementIndex)),
    combat: check(reviewAiCharacterProposalCombat(proposal)),
    catalogNormalization: check(warningProbe ? normalizationIssues(warningProbe, normalizationOptions) : proposal.warnings),
  };
}

// The product caps review warnings. With a clear warning list the same
// normalizer exposes the remediation even when the response filled the list.
function normalizationIssues(input: unknown, options: NormalizeAiProposalOptions): string[]
{
  const result = normalizeAiProposalIdentifiers(input, options);
  if (!result || typeof result !== 'object' || !('warnings' in result) || !Array.isArray(result.warnings)) return [];
  return result.warnings.filter(value => typeof value === 'string');
}

const unknownManeuver = {
  ...passingProposal,
  combat: {
    ...passingProposal.combat,
    maneuvers: passingProposal.combat.maneuvers.map(maneuver => ({
      ...maneuver, id: 'unknown-maneuver', name: 'Wymyślony manewr',
    })),
  },
};

export const controlCaseId = 'dock-guard';
export const controls: readonly { label: string; fails: CheckName | null; output: string }[] = [
  { label: 'valid, with matching catalog IDs and satisfied prerequisite', fails: null, output: JSON.stringify(passingProposal) },
  { label: 'malformed JSON', fails: 'schema', output: '{malformed' },
  { label: 'valid JSON, invalid proposal shape', fails: 'schema', output: '{}' },
  {
    label: 'unknown race is rejected at acceptance',
    fails: 'acceptance',
    output: JSON.stringify({ ...passingProposal, header: { ...passingProposal.header, raceId: 'unknown-race' } }),
  },
  {
    label: 'known maneuver without its prerequisite',
    fails: 'requirements',
    output: JSON.stringify({ ...passingProposal, perks: [] }),
  },
  {
    label: 'one-die attack pool',
    fails: 'combat',
    output: JSON.stringify({
      ...passingProposal,
      combat: {
        ...passingProposal.combat,
        offenses: passingProposal.combat.offenses.map(offense => ({
          ...offense, leadingWeapon: { ...offense.leadingWeapon, amount: 1 },
        })),
      },
    }),
  },
  {
    label: 'unrecognized maneuver removed during normalization',
    fails: 'catalogNormalization',
    output: JSON.stringify(unknownManeuver),
  },
  {
    label: 'removed entry with full response warning list',
    fails: 'catalogNormalization',
    output: JSON.stringify({
      ...unknownManeuver, warnings: Array.from({ length: 20 }, (_, index) => `Uwagi autora ${index + 1}.`),
    }),
  },
];
