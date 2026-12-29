import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormProvider, useForm } from 'react-hook-form';
import { expect, it, vi } from 'vitest';
import { ManeuverEffectsEditableFields } from '../ManeuverEffectsEditableFields';
import { duelRanks } from '@/domain/combat-lab/engine/duelRules';

function renderManeuver(initial: Record<string, unknown>)
{
  const save = vi.fn();
  function Editor()
  {
    const form = useForm({ defaultValues: initial });
    return <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(values => save(values))}>
        <ManeuverEffectsEditableFields />
        <button type="submit">Zapisz</button>
      </form>
    </FormProvider>;
  }
  render(<Editor />);
  return save;
}

it('renders legacy defaults and updates the description when an effect is authored', () => {
  renderManeuver({});
  expect(screen.getByText('Brak efektów do podglądu.')).toBeVisible();
  expect(screen.getByText('Brak efektów.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '+ Dodaj efekt' }));
  expect(screen.getByText('Zadaje 1 obrażeń zwyczajnych.')).toBeVisible();
  const bonus = within(screen.getByText('bonus').parentElement!).getByRole('spinbutton');
  fireEvent.change(bonus, { target: { value: '4' } });
  expect(screen.getByText('Zadaje 4 obrażeń zwyczajnych.')).toBeVisible();
});


it('authors a Fencing test penalty separately from Fencing and parry', async () => {
  const effects = [{ type: 'stat', mode: 'self', duration: 1, parry: 2 }];
  const save = renderManeuver({ effects });
  const testModifier = within(screen.getByText('testy Fechtunku').parentElement!).getByRole('spinbutton');

  fireEvent.change(testModifier, { target: { value: '-2' } });
  expect(screen.getByText(/parowanie \+2, testy Fechtunku -2/)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith({
    effects: [{ ...effects[0], fencingTest: -2 }],
  }));
});


it('authors a physical attack damage modifier separately from general damage', async () => {
  const effects = [{ type: 'stat', mode: 'self', duration: 1, damage: 1 }];
  const save = renderManeuver({ effects });
  const modifier = within(screen.getByText('obrażenia ataku fizycznego').parentElement!).getByRole('spinbutton');

  fireEvent.change(modifier, { target: { value: '-3' } });
  expect(screen.getByText(/obrażenia \+1, obrażenia ataku fizycznego -3/)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith({
    effects: [{ ...effects[0], physicalDamage: -3 }],
  }));
});

it('keeps the authored maneuver while moving between all simulation states', async () => {
  const user = userEvent.setup();
  const maneuver = {
    id: 'first', name: 'Odepchnięcie', description: 'Ruch', grade: 2, price: 5, tags: ['walka'],
    castTime: 'Natychmiastowa', cooldown: 2, effects: [{ type: 'push', distance: 2 }],
    simulatable: true, unsupportedReason: 'Wcześniejsza uwaga',
  };
  const save = renderManeuver(maneuver);
  const status = () => within(screen.getByText('Status symulacji').parentElement!).getByRole('combobox');
  expect(screen.getByText('Odpycha o 2.')).toBeVisible();
  expect(status()).toHaveTextContent('symulowalny');

  await user.click(status());
  await user.click(await screen.findByRole('option', { name: 'niesymulowalny' }));
  expect(screen.getByRole('status')).toHaveTextContent('Efekty wyłączone');
  const reason = screen.getByRole('textbox');
  expect(reason).toHaveValue('Wcześniejsza uwaga');
  fireEvent.change(reason, { target: { value: 'Nieznany stan' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith({ ...maneuver, simulatable: false, unsupportedReason: 'Nieznany stan' }));

  await user.click(status());
  await user.click(await screen.findByRole('option', { name: 'nieoceniony' }));
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Odpycha o 2');
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ simulatable: null, effects: maneuver.effects })));

  await user.click(status());
  await user.click(await screen.findByRole('option', { name: 'symulowalny' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ simulatable: true })));
});

it('shows an empty reason field for a legacy maneuver marked unsupported', () => {
  renderManeuver({ name: 'Stary manewr', simulatable: false, effects: [{ type: 'push', distance: 2 }] });
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.getByText('Efekty wyłączone: rekord oznaczono jako niesymulowalny.')).toBeVisible();
});

it('previews the reviewed Jager rule from its historical hold', () => {
  const jager = duelRanks.find(rank => rank.rule === 'jager' && rank.grade === 1)!;
  renderManeuver({ ...jager, effects: [], simulatable: false, unsupportedReason: jager.historicalReason });
  expect(screen.getByRole('status')).toHaveTextContent('Działanie zgodne z opisem.');
});
