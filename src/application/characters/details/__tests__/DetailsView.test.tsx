import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CreateEmptyCharacter } from '@/domain/characters/Character';
import { CreateDefaultPerk } from '@/domain/characters/Perk';
import { CreateDefaultRace } from '@/domain/Race';
import DetailsView from '../DetailsView';

const character = {
  ...CreateEmptyCharacter({
    name: 'Saofie Diana Rakela',
    shortName: 'Saofie',
    description: 'pierwsza linia\n\ndruga linia',
    tags: ['postać'],
  }),
  perks: [],
};

describe('DetailsView', () => {
  it('uses the short name as the title and links to the character race', () => {
    const race = { ...CreateDefaultRace(), name: 'Pół Elf' };
    render(<DetailsView character={{ ...character, race }} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Saofie' })).toBeVisible();
    expect(screen.getByText('Saofie Diana Rakela')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Pół Elf' })).toHaveAttribute('href', '/compendium/races?search=P%C3%B3%C5%82%20Elf');
    expect(screen.getByText('postać')).toBeVisible();
  });

  it('preserves the original description and reveals long text on request', () => {
    const description = (character.description + '\n').repeat(20);
    render(<DetailsView character={{ ...character, description }} />);

    const paragraph = screen.getByText((_content, element) => element?.tagName === 'P' && element.textContent === description);
    expect(paragraph).toHaveClass('whitespace-pre-wrap', 'wrap-anywhere', 'line-clamp-6');

    fireEvent.click(screen.getByRole('button', { name: 'Pokaż więcej' }));

    expect(paragraph).not.toHaveClass('line-clamp-6');
    expect(paragraph.textContent).toBe(description);
    expect(screen.getByRole('button', { name: 'Pokaż mniej' })).toBeVisible();
  });

  it('avoids repeating an identical name or rendering empty sections', () => {
    render(<DetailsView character={{ ...character, shortName: character.name, description: '   ', tags: [] }} />);

    expect(screen.getAllByText(character.name)).toHaveLength(1);
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the perks count and filters the loaded perks by names and descriptions', () => {
    const perks = [
      { ...CreateDefaultPerk(), id: 'vigor', name: 'Wigor', description: 'Odzyskujesz siły.' },
      { ...CreateDefaultPerk(), id: 'resistance', name: 'Stalowy Opór', description: 'Premia do redukcji.' },
    ];
    render(<DetailsView character={{ ...character, perks }} />);

    expect(screen.getByRole('heading', { name: /atuty · 2/i })).toBeVisible();
    const search = screen.getByRole('searchbox', { name: 'Szukaj atutów' });

    fireEvent.change(search, { target: { value: 'stalowy' } });
    expect(screen.getByText('Stalowy Opór 1')).toBeVisible();
    expect(screen.queryByText('Wigor 1')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'odzyskujesz' } });
    expect(screen.getByText('Wigor 1')).toBeVisible();
    expect(screen.queryByText('Stalowy Opór 1')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'brak wyniku' } });
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
