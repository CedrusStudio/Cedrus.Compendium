import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { aiCharacterDraftStatusSchema } from '@/domain/ai-character-generation/aiCharacterGenerationSchemas';

const hour = 60 * 60 * 1000;
const utcInstant = z.iso.datetime().transform(value => Date.parse(value));
const identifier = z.string().trim().min(1);
const persistedId = identifier.nullish();

const cohortRow = z.object({
  id: identifier,
  provider: identifier,
  model: identifier,
  createdAt: utcInstant,
});

const ledgerSchema = cohortRow.extend({
  state: z.enum(['reserved', 'completed', 'released']),
  draftId: persistedId,
  actualMicroUsd: z.number().int().nonnegative().nullish(),
});

const draftSchema = cohortRow.extend({
  status: aiCharacterDraftStatusSchema,
  promptVersion: identifier,
  acceptedAt: utcInstant.nullish(),
  acceptedCharacterId: persistedId,
});

const manifestSchema = z.object({
  createdAt: utcInstant,
  collections: z.array(z.object({ model: identifier, count: z.number().int().nonnegative() })),
});

const optionsSchema = z.object({
  snapshot: identifier,
  provider: identifier,
  model: identifier,
  'from-utc': utcInstant,
  'to-utc': utcInstant,
  'accept-hours': z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(168)),
});

function readJson(directory: string, filename: string): unknown
{
  return JSON.parse(readFileSync(join(directory, filename), 'utf8'));
}

function readRows<T extends { id: string }>(
  directory: string,
  model: string,
  schema: z.ZodType<T>,
  manifest: z.output<typeof manifestSchema>,
): T[]
{
  const rows = z.array(schema).parse(readJson(directory, model + '.json'));
  const listed = manifest.collections.filter(entry => entry.model === model);
  if (listed.length !== 1 || listed[0].count !== rows.length) {
    throw new Error(`${model} row count does not match the snapshot manifest.`);
  }
  if (new Set(rows.map(row => row.id)).size !== rows.length) {
    throw new Error(`The ${model} snapshot contains duplicate record IDs.`);
  }
  return rows;
}

function report(options: z.output<typeof optionsSchema>)
{
  const { snapshot, provider, model, 'from-utc': from, 'to-utc': to, 'accept-hours': acceptHours } = options;
  const manifest = manifestSchema.parse(readJson(snapshot, '_manifest.json'));
  if (from >= to || to > manifest.createdAt) {
    throw new Error('Use a nonempty UTC cohort interval ending by the snapshot time.');
  }

  const inCohort = (row: z.output<typeof cohortRow>) =>
    row.provider === provider && row.model === model && row.createdAt >= from && row.createdAt < to;
  const ledger = readRows(snapshot, 'AiGenerationLedger', ledgerSchema, manifest).filter(inCohort);
  const drafts = readRows(snapshot, 'AiCharacterDraft', draftSchema, manifest).filter(inCohort);
  const horizon = acceptHours * hour;
  const mature = manifest.createdAt >= to + horizon;
  const draftIds = new Set(drafts.map(draft => draft.id));
  const linkedDrafts = new Set(ledger.flatMap(row => row.draftId && draftIds.has(row.draftId) ? [row.draftId] : []));
  const acceptedCardIds = new Set<string>();

  const spending = {
    ledgerRows: ledger.length,
    pricedCompleted: 0,
    unpricedCompleted: 0,
    reserved: 0,
    released: 0,
    withoutDraftId: 0,
    linkedOutsideDraftCohort: 0,
    knownMicroUsd: 0,
  };

  for (const row of ledger) {
    if (!row.draftId) spending.withoutDraftId++;
    else if (!draftIds.has(row.draftId)) spending.linkedOutsideDraftCohort++;
    if (row.state === 'completed') {
      if (row.actualMicroUsd === null || row.actualMicroUsd === undefined) spending.unpricedCompleted++;
      else {
        spending.pricedCompleted++;
        spending.knownMicroUsd += row.actualMicroUsd;
      }
    } else {
      spending[row.state]++;
    }
  }

  const acceptance = {
    draftRows: drafts.length,
    statuses: { pending: 0, accepted: 0, rejected: 0, invalid: 0, expired: 0 },
    withoutLedgerLink: drafts.length - linkedDrafts.size,
    acceptedMissingTimestampOrCardId: 0,
    acceptedOutsideWindow: 0,
    acceptedWithinWindow: 0,
    uniqueAcceptedCards: 0,
  };
  for (const draft of drafts) {
    acceptance.statuses[draft.status]++;
    if (draft.status !== 'accepted') continue;
    if (draft.acceptedAt === null || draft.acceptedAt === undefined || !draft.acceptedCharacterId) {
      acceptance.acceptedMissingTimestampOrCardId++;
      continue;
    }
    if (draft.acceptedAt < draft.createdAt || draft.acceptedAt > draft.createdAt + horizon || draft.acceptedAt > manifest.createdAt) {
      acceptance.acceptedOutsideWindow++;
      continue;
    }
    acceptance.acceptedWithinWindow++;
    acceptedCardIds.add(draft.acceptedCharacterId);
  }
  acceptance.uniqueAcceptedCards = acceptedCardIds.size;

  if (!Number.isSafeInteger(spending.knownMicroUsd)) throw new Error('Cohort cost exceeds the safe integer range.');

  return {
    cohort: {
      provider, model, fromUtc: new Date(from).toISOString(), toUtcExclusive: new Date(to).toISOString(),
      snapshotUtc: new Date(manifest.createdAt).toISOString(), acceptanceWindowHours: acceptHours, mature,
      draftPromptVersions: [...new Set(drafts.map(draft => draft.promptVersion))].sort(),
    },
    spending,
    acceptance: {
      ...acceptance,
      fractionAcceptedWithinWindow: drafts.length > 0 ? acceptance.acceptedWithinWindow / drafts.length : null,
    },
    knownMicroUsdPerAcceptedCard: spending.pricedCompleted > 0 && acceptedCardIds.size > 0
      ? spending.knownMicroUsd / acceptedCardIds.size
      : null,
    incomplete: !mature || spending.reserved > 0 || spending.released > 0 || spending.unpricedCompleted > 0
      || spending.pricedCompleted === 0 || acceptance.acceptedMissingTimestampOrCardId > 0,
    attribution: 'provider-model-period-aggregate',
  };
}

try {
  const { values } = parseArgs({
    options: {
      snapshot: { type: 'string' },
      provider: { type: 'string' },
      model: { type: 'string' },
      'from-utc': { type: 'string' },
      'to-utc': { type: 'string' },
      'accept-hours': { type: 'string' },
    },
  });
  const result = report(optionsSchema.parse(values));
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'The accepted-card cost report failed.');
  process.exitCode = 1;
}
