import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeSnapshot } from '@/domain/combat-lab/engine/__tests__/engineFixtures';
import { aggregateResults } from '@/domain/combat-lab/simulation/aggregateResults';
import { COMBAT_RULES_VERSION } from '@/domain/combat-lab/persistence/SavedSimulation';
import { SavedRunView } from './SavedRunView';

const load = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-query', () => ({ useQuery: load }));
vi.mock('@/common/hooks/useApiKey', () => ({ useApiKey: () => ({}) }));
vi.mock('@/infrastructure/clients/combatLabClient', () => ({ default: {} }));
vi.mock('../replay/CombatReplay', () => ({ CombatReplay: () => <div>Replay</div> }));
vi.mock('./SimulationSummaryView', () => ({ SimulationSummaryView: () => <div>Stored summary</div> }));

function show(rulesVersion?: string, bId = 'b') {
  load.mockReturnValue({ data: {
    name: 'Test',
    configuration: { rulesVersion, a: makeSnapshot('a'), b: makeSnapshot(bId), count: 1, seedStart: 2 },
    result: aggregateResults([]),
  } });
  render(<SavedRunView id="test" />);
}

describe('saved run compatibility', () => {
  it.each([undefined, 'duel-2', 'duel-3', 'duel-4', 'duel-5', 'unknown'])('keeps the original summary without replay for %s', version => {
    show(version);
    expect(screen.getByText('Stored summary')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Wynik historyczny');
    if (version) expect(screen.getByRole('status')).toHaveTextContent(version);
    expect(screen.queryByText('Replay')).toBeNull();
  });

  it('does not silently assign a new interpretation to old, colliding sides', () => {
    show(COMBAT_RULES_VERSION, 'a');
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByText('Replay')).toBeNull();
  });

  it.each(['duel-13', 'duel-14', 'duel-22', 'duel-23', 'duel-24', COMBAT_RULES_VERSION])('offers replay for supported %s', version => {
    show(version);
    expect(screen.getByText('Replay')).toBeVisible();
  });
});
