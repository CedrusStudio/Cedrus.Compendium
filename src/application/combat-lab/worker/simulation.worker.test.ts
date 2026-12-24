import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSnapshot } from '@/domain/combat-lab/engine/__tests__/engineFixtures';
import { duelParticipants } from '@/domain/combat-lab/engine/participants';
import { COMBAT_RULES_VERSION, DUEL_20_RULES_VERSION } from '@/domain/combat-lab/persistence/SavedSimulation';
import { loadPlugins } from '@/domain/combat-lab/plugins/loadPlugins';
import { canReplay, reproduceFight, resolveSavedPolicy } from '@/domain/combat-lab/persistence/reproduceFight';
import { summarizeCombat } from '@/domain/combat-lab/simulation/summarizeCombat';
import type { SimulationWorkerRequest, SimulationWorkerResponse } from './simulationMessages';

let receive: (event: MessageEvent<SimulationWorkerRequest>) => void;
let messages: SimulationWorkerResponse[];
beforeEach(() => {
  vi.resetModules();
  messages = [];
  vi.stubGlobal('self', {
    addEventListener: (_type: string, handler: typeof receive) => { receive = handler; },
    postMessage: (message: SimulationWorkerResponse) => messages.push(message),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('simulation worker with the real engine', () => {
  it('sends actual progress and an optional-summary-only outcome', async () => {
    await import('./simulation.worker');
    receive(new MessageEvent('message', { data: {
      a: makeSnapshot('a'), b: makeSnapshot('b'), count: 501, seedStart: 11, maxRounds: 1, includeResults: false,
    } }));
    expect(messages.slice(0, 2)).toEqual([
      { type: 'progress', completed: 500, total: 501 },
      { type: 'progress', completed: 501, total: 501 },
    ]);
    expect(messages[2]).toMatchObject({ type: 'done', summary: { count: 501 }, results: [] });
  });

  it('replays the worker result with the saved identities, range and distance', async () => {
    await import('./simulation.worker');
    const card = makeSnapshot('archer', { attackKind: 'rangedPhysical', precisionValue: 5 });
    const data = {
      ...duelParticipants(card, card), count: 8, seedStart: 91, maxRounds: 4, distanceST: 12,
      rulesVersion: COMBAT_RULES_VERSION,
    };
    receive(new MessageEvent('message', { data }));
    const saved = structuredClone(data);
    const replayed = Array.from({ length: saved.count }, (_, i) =>
      summarizeCombat(reproduceFight(saved, saved.seedStart + i)));
    expect(messages.at(-1)).toMatchObject({ type: 'done', results: replayed });
    expect(replayed.every(r => r.winnerId === null)).toBe(true);
    for (const rulesVersion of [undefined, 'duel-2', 'duel-3', 'duel-4', 'unknown']) {
      const legacy = { ...saved, rulesVersion };
      expect(canReplay(legacy)).toBe(false);
      expect(() => reproduceFight(legacy, 91)).toThrow(/rules version/);
    }
    for (const rulesVersion of [DUEL_20_RULES_VERSION, 'unknown']) {
      receive(new MessageEvent('message', { data: { ...data, rulesVersion } }));
      expect(messages.at(-1)).toEqual({ type: 'error', message: 'Simulation rules version mismatch.' });
    }
  });

  it('rejects unknown strategies before publishing any results', async () => {
    await import('./simulation.worker');
    const data = {
      a: makeSnapshot('a'), b: makeSnapshot('b'), count: 1, seedStart: 2,
      rulesVersion: COMBAT_RULES_VERSION, policyB: { name: 'missing-plugin' },
    };
    receive(new MessageEvent('message', { data }));
    expect(messages).toEqual([{ type: 'error', message: expect.stringMatching(/unavailable policy/) }]);
    expect(() => reproduceFight(data, 2)).toThrow(/unavailable policy/);
  });

  it('resolves registered plugins in both the worker and replay context', async () => {
    await import('./simulation.worker');
    loadPlugins();
    const data = {
      a: makeSnapshot('a'), b: makeSnapshot('b'), count: 1, seedStart: 7,
      rulesVersion: COMBAT_RULES_VERSION, policyA: { name: 'defensive' },
    };
    receive(new MessageEvent('message', { data }));
    expect(resolveSavedPolicy(data.policyA)?.name).toBe('defensive');
    expect(messages.at(-1)).toMatchObject({ type: 'done', results: [summarizeCombat(reproduceFight(data, 7))] });
  });

  it('transports a computation failure as an error response', async () => {
    await import('./simulation.worker');
    receive(new MessageEvent('message', { data: { a: makeSnapshot('a'), b: makeSnapshot('b'), count: 1.5 } }));
    expect(messages).toEqual([{ type: 'error', message: 'Simulation count must be a non-negative safe integer.' }]);
  });
});
