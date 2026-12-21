import { afterEach, describe, expect, it } from 'vitest'

import { renderReview } from '../../../scripts/warrior-review/render'
import type { ReviewRow } from '../../../scripts/warrior-review/types'

function row(override: Partial<ReviewRow> = {}): ReviewRow {
  return {
    kind: 'Stance', id: 'rank-two', name: 'Łuk', grade: 2,
    description: 'Oryginalny opis', proposal: 'Krótszy opis',
    changes: [], questions: [], effectNotes: [], familyNotes: [], complexRules: [],
    scope: 'warrior', scopeReasons: [], users: 2, warriors: 2,
    mapping: 'present', effectsJson: '{"value":2}', metadata: [], source: 'synthetic',
    ...override,
  }
}

function open(rows: ReviewRow[]) {
  const iframe = document.createElement('iframe')
  document.body.append(iframe)
  const page = iframe.contentDocument!
  page.open()
  page.write(renderReview({
    schemaVersion: 1, sourceRevision: 'test', createdAt: '2026-01-01',
    manifestSha256: 'synthetic', characters: 3, warriors: 2, warnings: [], rows,
  }))
  page.close()
  return page
}

function select(page: Document, id: string, value: string) {
  const control = page.querySelector<HTMLSelectElement>('#' + id)!
  control.value = value
  control.dispatchEvent(new Event('change'))
}

afterEach(() => document.body.replaceChildren())

describe('warrior catalog offline review', () => {
  it('finds family-level warnings when individual ranks have no questions', () => {
    const page = open([row({ name: 'Osa', familyNotes: ['Nieciągła numeracja rang.'] }), row({ name: 'Gryf' })])
    for (const filter of ['family', 'yes']) {
      select(page, 'verify', filter)
      expect(page.querySelector('#families')?.textContent).toContain('Osa')
      expect(page.querySelector('#families')?.textContent).not.toContain('Gryf')
    }
  })

  it('combines filters and keeps the full kind-and-name family in rank order', () => {
    const page = open([
      row(),
      row({ id: 'rank-one', grade: 1, scope: 'shared', mapping: 'missing', questions: ['Jaki limit?'] }),
      row({ id: 'other-kind', kind: 'Perk', grade: 3 }),
    ])

    const search = page.querySelector<HTMLInputElement>('#search')!
    search.value = 'luk'
    search.dispatchEvent(new Event('input'))
    expect(page.querySelectorAll('#families button')).toHaveLength(2)
    select(page, 'kind', 'Stance')
    select(page, 'scope', 'shared')
    select(page, 'mapping', 'missing')
    select(page, 'verify', 'yes')
    expect(page.querySelector('#result')?.textContent).toBe('Rodziny: 1 · pasujące wpisy: 1')
    const ranks = Array.from(page.querySelectorAll('article'))
    expect(ranks.map(rank => rank.querySelector('h3')?.textContent)).toEqual(['Ranga 1', 'Ranga 2'])
    expect(ranks[0].textContent).toContain('Jaki limit?')
    expect(ranks[1].dataset.match).toBe('false')
    expect(ranks[1].textContent).toContain('{"value":2}')
    select(page, 'verify', 'no')
    expect(page.querySelectorAll('article')).toHaveLength(0)
    expect(page.querySelector('#family')?.textContent).toContain('Brak rodzin')
  })

  it('keeps the perk audit independent of simulation status and safely renders its notes', () => {
    const page = open([
      row({ name: 'Straż' }),
      row({ kind: 'Perk', name: 'Riposta', mapping: 'not-modeled', perkAudit: { stage: 'event', note: '<b>Warunek</b>' } }),
      row({ kind: 'Perk', name: 'Inny', mapping: 'not-modeled', perkAudit: { stage: 'manual', note: 'Do oceny' } }),
    ])
    select(page, 'perkStage', 'event')
    expect(page.querySelector('#family h2')?.textContent).toBe('Riposta')
    expect(page.querySelector('article')?.textContent).toContain('<b>Warunek</b>')
    expect(page.querySelector('article b')).toBeNull()
    select(page, 'mapping', 'present')
    expect(page.querySelectorAll('article')).toHaveLength(0)
    select(page, 'perkStage', '')
    expect(page.querySelector('#family h2')?.textContent).toBe('Straż')
  })

  it('combines rule area, coverage status and stored effect filters while preserving family ranks', () => {
    const page = open([
      row({
        name: 'Stadne Wycie', grade: 1, mapping: 'incomplete',
        complexRules: [{ area: 'group', status: 'manual', reason: '<b>Skład stada</b>', impact: 'Sprawdź wspólny limit.' }],
      }),
      row({
        name: 'Stadne Wycie', grade: 2, mapping: 'missing',
        complexRules: [{ area: 'group', status: 'manual', reason: 'Skład stada', impact: 'Sprawdź wspólny limit.' }],
      }),
      row({
        name: 'Podpora', mapping: 'incomplete',
        complexRules: [
          { area: 'group', status: 'candidate', reason: 'Sojusznicy', impact: 'Sprawdź zasięg.' },
          { area: 'variant', status: 'manual', reason: 'Wybór', impact: 'Sprawdź moment deklaracji.' },
        ],
      }),
    ])
    select(page, 'complexArea', 'group')
    select(page, 'complexStatus', 'manual')
    select(page, 'mapping', 'incomplete')
    expect(page.querySelector('#result')?.textContent).toBe('Rodziny: 1 · pasujące wpisy: 1')
    expect(page.querySelector('#family h2')?.textContent).toBe('Stadne Wycie')
    expect(page.querySelectorAll('article')).toHaveLength(2)
    expect(page.querySelector('article[data-match=true]')?.textContent).toContain('<b>Skład stada</b>')
    expect(page.querySelector('article b')).toBeNull()
    expect(page.querySelector('article[data-match=true]')?.textContent).toContain('Niepełny zapis')
    expect(page.querySelector('article[data-match=false]')?.textContent).toContain('Brak zapisu')
    expect(page.querySelector('main')?.textContent).toContain('Pojedynek nie pozwala ocenić siły reguł grupowych')
    expect(page.querySelector('main')?.textContent).toContain('Brak obsługi oznacza lukę w ocenie skuteczności')
    select(page, 'complexStatus', 'candidate')
    expect(page.querySelector('#family h2')?.textContent).toBe('Podpora')
  })

  it('paginates families and displays a selected result', () => {
    const page = open(Array.from({ length: 1800 }, (_, index) =>
      row({ name: 'Postawa ' + String(index).padStart(4, '0') })))
    expect(page.querySelectorAll('#families button')).toHaveLength(12)
    expect(page.querySelectorAll('article')).toHaveLength(1)
    page.querySelector<HTMLButtonElement>('#next')!.click()
    expect(page.querySelector('#page')?.textContent).toBe('2 / 150')
    page.querySelector<HTMLButtonElement>('#families button')!.click()
    expect(page.querySelector('#family h2')?.textContent).toBe('Postawa 0012')
    expect(page.querySelector('[aria-pressed=true]')?.textContent).toContain('Postawa 0012')
  })

  it('filters assigned ranks and the individual review queues', () => {
    const page = open([
      row({ name: 'Zmiana', scope: 'shared' }),
      row({ name: 'Pytanie', proposal: 'Oryginalny opis', questions: ['Jaki cel?'] }),
      row({ name: 'Efekt', proposal: 'Oryginalny opis', effectNotes: ['Sprawdź efekt'], warriors: 0 }),
    ])
    const families = () => Array.from(page.querySelectorAll('#families button'), button => button.textContent)
    select(page, 'verify', 'changes')
    expect(families()).toEqual(['Zmiana · Postawa (1/1)'])
    select(page, 'verify', 'questions')
    expect(families()).toEqual(['Pytanie · Postawa (1/1)'])
    select(page, 'verify', 'effects')
    expect(families()).toEqual(['Efekt · Postawa (1/1)'])
    select(page, 'scope', 'assigned')
    expect(families()).toEqual([])
    select(page, 'verify', '')
    expect(families()).toEqual(['Pytanie · Postawa (1/1)', 'Zmiana · Postawa (1/1)'])
    expect(page.querySelector('#provenance')?.textContent).toContain('Data eksportu: 2026-01-01')
  })

  it('sorts by the largest number of warriors on a matching rank, with alphabetical ties', () => {
    const page = open([
      row({ name: 'Alfa', grade: 1, warriors: 4 }),
      row({ name: 'Alfa', grade: 2, warriors: 4 }),
      row({ name: 'Alfa', grade: 3, warriors: 99, scope: 'other' }),
      row({ name: 'Beta', warriors: 5 }),
      row({ name: 'Gamma', warriors: 5 }),
    ])
    select(page, 'scope', 'warrior')
    select(page, 'sort', 'warriors')
    expect(Array.from(page.querySelectorAll('#families button'), button => button.textContent)).toEqual([
      'Beta · Postawa (1/1)', 'Gamma · Postawa (1/1)', 'Alfa · Postawa (2/3)',
    ])
    expect(page.querySelector('#family h2')?.textContent).toBe('Beta')
  })

  it('shows markup from data as literal text', () => {
    const injected = '</script><img src=x><script>document.body.id="injected"</script>'
    const page = open([row({ name: injected, proposal: injected, effectsJson: injected })])
    expect(page.querySelectorAll('img, #injected')).toHaveLength(0)
    expect(page.querySelectorAll('script')).toHaveLength(2)
    expect(page.querySelector('article')?.textContent).toContain(injected)
  })
})
