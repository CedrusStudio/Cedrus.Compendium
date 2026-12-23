import { complexReviewAreas, complexReviewStatuses } from '../../src/domain/data-quality/warriorComplexReview'
import type { CatalogReview } from './types.ts'

export function renderReview(report: CatalogReview): string {
  // Escape every opening angle bracket before embedding JSON in a raw-text element.
  const data = JSON.stringify(report).replace(/</g, '\\u003c')

  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Wojownicy · Przegląd katalogu i atutów</title>
<style>
* { box-sizing: border-box }
body { margin: 0; overflow-wrap: anywhere; background: #f6f5f0; color: #192f34; font: 16px/1.5 system-ui, sans-serif }
header { background: #113a3d; color: #e5f5ec; border-bottom: 5px solid #dfa86c }
.wrap { margin: auto; max-width: 1240px; padding: 22px clamp(14px, 4vw, 48px) }
.eyebrow { color: #ffd697; font-size: .85rem; font-weight: 650 }
h1, h2, h3 { font-family: Georgia, serif; font-weight: normal; line-height: 1.15 }
h1 { font-size: clamp(2rem, 5vw, 3.2rem); margin: .25em 0 }
h2 { font-size: 1.7rem; margin: 0 0 .45em }
h3 { font-size: 1.4rem; margin: 0 }
h4 { margin: 0 0 .35em }
p { margin: .35em 0 .7em }
.stats, .pager, .badges { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem }
.stats { margin-top: 1rem }
.stats strong { font-size: 1.35rem }
.filters, .layout, .comparison { display: grid; gap: 12px }
.filters { grid-template-columns: repeat(auto-fit, minmax(min(100%, 166px), 1fr)); margin-bottom: 16px }
.layout { grid-template-columns: minmax(220px, 1fr) minmax(0, 3fr); align-items: start; gap: 20px }
.comparison { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 12px }
label, summary { font-weight: 650 }
input, select, button { font: inherit; color: inherit; padding: 8px; border: 1px solid #879e99; border-radius: 6px; background: white; min-height: 44px }
input, select, .families button { display: block; width: 100% }
button, summary { cursor: pointer }
button:disabled { cursor: default; opacity: .6 }
:focus-visible { outline: 3px solid #a25422; outline-offset: 2px }
.families { display: grid; gap: 6px; margin: 8px 0 }
.families button { text-align: left; overflow-wrap: anywhere }
.families button[aria-pressed=true] { background: #e0efe7; border-color: #1c6b59 }
article { background: white; padding: clamp(12px, 3vw, 20px); border: 1px solid #cad7ce; border-radius: 10px; margin-bottom: 12px; overflow-wrap: anywhere }
article[data-match=false] { border-style: dashed }
.comparison section { background: #f2f1ec; border-radius: 7px; padding: 10px }
.comparison section + section { background: #eaf5ee }
.description { white-space: pre-wrap }
.badge { padding: .2em .65em; border-radius: 1em; background: #ebf1ef; font-size: .85rem }
.flag { background: #f9e9cc; color: #6b3b0d }
details { margin-top: .75rem; border-top: 1px solid #d5dfd9; padding-top: .65rem }
pre { white-space: pre-wrap; overflow-wrap: anywhere }
footer { margin-top: 1.5rem; border-top: 1px solid #a5b7af; overflow-wrap: anywhere }
@media (max-width: 700px) { .layout, .comparison { grid-template-columns: minmax(0, 1fr) } }
</style>
</head>
<body>
<header><div class="wrap">
<p class="eyebrow">Cedrus · Compendium</p>
<h1>Wojownicy. Przegląd katalogu</h1>
<p>Porównaj opisy, zapisane efekty i użycie poszczególnych rang. Propozycje i pytania wymagają przeglądu.</p>
<div id="stats" class="stats"></div>
</div></header>
<main class="wrap">
<noscript>Włącz JavaScript, aby przeglądać zapisany katalog.</noscript>
<p>Brak obsługi oznacza lukę w ocenie skuteczności. Pojedynek nie pozwala ocenić siły reguł grupowych. Kandydaci wynikają z treści opisów i wymagają sprawdzenia.</p>
<section class="filters" aria-label="Filtry katalogu">
<label>Wyszukaj<input id="search" type="search" placeholder="Nazwa, opis lub identyfikator"></label>
<label>Rodzaj<select id="kind"></select></label>
<label>Zakres<select id="scope"></select></label>
<label>Status zapisu efektów<select id="mapping"></select></label>
<label>Etap naliczania atutu<select id="perkStage"></select></label>
<label>Obszar złożonej reguły<select id="complexArea"></select></label>
<label>Ocena obsługi reguły<select id="complexStatus"></select></label>
<label>Rodzaj przeglądu<select id="verify">
<option value="">Wszystkie</option><option value="yes">Do sprawdzenia</option><option value="no">Brak oznaczenia</option>
<option value="changes">Propozycje zmian</option><option value="effects">Uwagi o efektach</option><option value="questions">Pytania</option><option value="family">Uwagi o rangach</option>
</select></label>
<label>Kolejność rodzin<select id="sort"><option value="">Alfabetycznie</option><option value="warriors">Najwięcej wojowników na pasującą rangę</option></select></label>
</section>
<div class="layout">
<section aria-labelledby="families-title">
<h2 id="families-title">Rodziny</h2>
<p id="result" role="status"></p>
<div id="families" class="families"></div>
<div class="pager">
<button type="button" id="previous">Poprzednia</button>
<span id="page"></span>
<button type="button" id="next">Następna</button>
</div>
</section>
<section id="family" tabindex="-1" aria-label="Porównanie rang"></section>
</div>
<footer id="provenance"></footer>
</main>
<script type="application/json" id="report">${data}</script>
<script>
'use strict';
const byId = id => document.getElementById(id);
const report = JSON.parse(byId('report').textContent);
const kinds = { Maneuver: 'Manewr', Stance: 'Postawa', State: 'Stan', Perk: 'Atut' };
const scopes = {
  warrior: 'Tylko na kartach wojowników', shared: 'Wojownicy i inne postacie',
  linked: 'Powiązanie katalogowe', related: 'Inna ranga powiązanej rodziny',
  candidate: 'Kandydat wg tagów', other: 'Pozostałe'
};
const perkStages = {
  sheet: 'Statystyki karty', profile: 'Profil lub warunek', event: 'Zdarzenie w walce', manual: 'Ocena ręczna'
};
const statuses = {
  present: 'Zapis obecny', unsupported: 'Zapis nieobsługiwany',
  missing: 'Brak zapisu', invalid: 'Nieprawidłowy zapis', incomplete: 'Niepełny zapis', 'not-modeled': 'Bez osobnego pola efektów'
};
const complexAreas = ${JSON.stringify(complexReviewAreas)};
const complexStatuses = ${JSON.stringify(complexReviewStatuses)};
const effectGaps = ['missing', 'unsupported', 'invalid', 'incomplete'];
const pageSize = 12;
const familyKey = row => JSON.stringify([row.kind, row.name]);
const searchable = text => text.toLocaleLowerCase('pl').normalize('NFD')
  .replace(/[\\u0300-\\u036f]/g, '').replace(/ł/g, 'l').trim();
const needsVerification = row => row.familyNotes.length > 0 || row.questions.length > 0 || row.effectNotes.length > 0
  || effectGaps.includes(row.mapping) || row.complexRules.some(rule => rule.status !== 'modeled');
const reviewFilters = {
  yes: needsVerification,
  no: row => !needsVerification(row),
  changes: row => row.proposal !== row.description,
  effects: row => row.effectNotes.length > 0,
  family: row => row.familyNotes.length > 0,
  questions: row => row.questions.length > 0
};
const families = new Map();
for (const row of report.rows) {
  const key = familyKey(row);
  if (!families.has(key)) families.set(key, []);
  families.get(key).push(row);
}
for (const ranks of families.values()) ranks.sort((left, right) => left.grade - right.grade);
const orderedFamilies = Array.from(families.entries()).sort((left, right) => {
  const a = left[1][0];
  const b = right[1][0];
  return a.name.localeCompare(b.name, 'pl') || a.kind.localeCompare(b.kind);
});
const searchIndex = new Map(report.rows.map(row => [
  row, searchable([row.name, row.id, row.description, row.proposal].join('\\n'))
]));

function element(parent, tag, content = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = content;
  node.className = className;
  parent.append(node);
  return node;
}

function list(parent, heading, items) {
  if (!items.length) return;
  element(parent, 'h4', heading);
  const itemsList = element(parent, 'ul');
  for (const item of items) element(itemsList, 'li', item);
}

function showRank(parent, row, matches) {
  const card = element(parent, 'article');
  card.dataset.match = String(matches);
  element(card, 'h3', 'Ranga ' + row.grade);
  const badges = element(card, 'div', '', 'badges');
  element(badges, 'span', scopes[row.scope], 'badge');
  element(badges, 'span', statuses[row.mapping], effectGaps.includes(row.mapping) ? 'badge flag' : 'badge');
  if (row.perkAudit) {
    element(badges, 'span', perkStages[row.perkAudit.stage], 'badge');
    element(card, 'p', row.perkAudit.note);
  }
  if (needsVerification(row)) element(badges, 'span', 'Do sprawdzenia', 'badge flag');
  if (!matches) element(badges, 'span', 'Poza filtrem', 'badge');
  element(card, 'p', 'Przypisania na kartach: ' + row.users + ' · w tym u wojowników: ' + row.warriors);
  const comparison = element(card, 'div', '', 'comparison');
  const original = element(comparison, 'section');
  element(original, 'h4', 'Oryginał');
  element(original, 'p', row.description || 'Brak opisu', 'description');
  const proposal = element(comparison, 'section');
  element(proposal, 'h4', 'Propozycja redakcyjna');
  element(proposal, 'p', row.proposal || 'Brak propozycji', 'description');
  list(card, 'Zmiany', row.changes);
  list(card, 'Pytania do weryfikacji', row.questions);
  list(card, 'Uwagi o efektach', row.effectNotes);
  for (const rule of row.complexRules) {
    const group = element(card, 'section');
    element(group, 'h4', complexAreas[rule.area] + ' · ' + complexStatuses[rule.status]);
    element(group, 'p', rule.reason);
    element(group, 'p', rule.impact);
  }

  const recorded = element(card, 'details');
  element(recorded, 'summary', 'Zapisane efekty · ' + statuses[row.mapping]);
  element(recorded, 'pre', row.effectsJson && row.effectsJson !== 'null' ? row.effectsJson : 'Brak danych efektu');

  const details = element(card, 'details');
  element(details, 'summary', 'Zakres i źródło');
  list(details, 'Podstawa zakresu', row.scopeReasons);
  list(details, 'Metadane', row.metadata);
  element(details, 'p', row.id + ' · ' + row.source);
}

let currentPage = 0;
let selectedKey;
let visibleFamilies = [];
let matchedRows = new Set();

function showFamily() {
  const detail = byId('family');
  detail.replaceChildren();
  if (selectedKey === undefined) {
    element(detail, 'p', 'Brak rodzin dla wybranych filtrów.');
    return;
  }
  const ranks = families.get(selectedKey);
  const first = ranks[0];
  element(detail, 'h2', first.name);
  element(detail, 'p', kinds[first.kind] + ' · Rangi w rodzinie: ' + ranks.length);
  const areas = new Set(ranks.flatMap(row => row.complexRules.map(rule => complexAreas[rule.area])));
  if (areas.size) element(detail, 'p', Array.from(areas).join(' · '));
  const notes = Array.from(new Set(ranks.flatMap(row => row.familyNotes)));
  list(detail, 'Uwagi o rodzinie', notes);
  for (const row of ranks) showRank(detail, row, matchedRows.has(row));
}

function showPage() {
  const listing = byId('families');
  listing.replaceChildren();
  const start = currentPage * pageSize;
  for (const [key, ranks] of visibleFamilies.slice(start, start + pageSize)) {
    const row = ranks[0];
    const matches = ranks.filter(rank => matchedRows.has(rank)).length;
    const button = element(listing, 'button', row.name + ' · ' + kinds[row.kind] + ' (' + matches + '/' + ranks.length + ')');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(key === selectedKey));
    button.onclick = () => {
      selectedKey = key;
      showPage();
      showFamily();
      byId('family').focus();
    };
  }
  const pages = Math.ceil(visibleFamilies.length / pageSize);
  byId('page').textContent = pages ? (currentPage + 1) + ' / ' + pages : '0 / 0';
  byId('previous').disabled = currentPage === 0;
  byId('next').disabled = currentPage + 1 >= pages;
}

function filter() {
  const query = searchable(byId('search').value);
  const kind = byId('kind').value;
  const scope = byId('scope').value;
  const mapping = byId('mapping').value;
  const perkStage = byId('perkStage').value;
  const complexArea = byId('complexArea').value;
  const complexStatus = byId('complexStatus').value;
  const verification = byId('verify').value;
  matchedRows = new Set(report.rows.filter(row =>
    (!kind || row.kind === kind)
    && (!scope || (scope === 'assigned' ? row.warriors > 0 : row.scope === scope))
    && (!mapping || row.mapping === mapping)
    && (!perkStage || row.perkAudit?.stage === perkStage)
    && ((!complexArea && !complexStatus) || row.complexRules.some(rule =>
      (!complexArea || rule.area === complexArea) && (!complexStatus || rule.status === complexStatus)))
    && (!verification || reviewFilters[verification](row))
    && searchIndex.get(row).includes(query)
  ));
  visibleFamilies = orderedFamilies.filter(([, ranks]) => ranks.some(row => matchedRows.has(row)));
  if (byId('sort').value === 'warriors') {
    const usage = new Map(visibleFamilies.map(([key, ranks]) => [
      key, Math.max(...ranks.filter(row => matchedRows.has(row)).map(row => row.warriors))
    ]));
    visibleFamilies.sort(([left], [right]) => usage.get(right) - usage.get(left));
  }
  const selectedIndex = visibleFamilies.findIndex(([key]) => key === selectedKey);
  if (selectedIndex < 0) selectedKey = visibleFamilies[0]?.[0];
  currentPage = Math.floor(Math.max(0, selectedIndex) / pageSize);
  byId('result').textContent = 'Rodziny: ' + visibleFamilies.length + ' · pasujące wpisy: ' + matchedRows.size;
  showPage();
  showFamily();
}

for (const [id, options] of [['kind', kinds], ['scope', scopes], ['mapping', statuses], ['perkStage', perkStages],
  ['complexArea', complexAreas], ['complexStatus', complexStatuses]]) {
  const select = byId(id);
  element(select, 'option', 'Wszystkie').value = '';
  if (id === 'scope') element(select, 'option', 'Wszystkie na kartach wojowników').value = 'assigned';
  for (const [value, label] of Object.entries(options)) element(select, 'option', label).value = value;
  select.addEventListener('change', filter);
}
byId('verify').addEventListener('change', filter);
byId('sort').addEventListener('change', () => {
  selectedKey = undefined;
  filter();
});
byId('search').addEventListener('input', filter);
byId('previous').onclick = () => { currentPage--; showPage(); };
byId('next').onclick = () => { currentPage++; showPage(); };
for (const [label, value] of [
  ['Rodziny', families.size], ['Wpisy', report.rows.length], ['Wojownicy', report.warriors],
  ['Postacie', report.characters], ['Do sprawdzenia', report.rows.filter(needsVerification).length]
]) {
  const stat = element(byId('stats'), 'span');
  stat.append(label + ': ');
  element(stat, 'strong', String(value));
}
const provenance = byId('provenance');
element(provenance, 'h2', 'Źródło przeglądu');
element(provenance, 'p', 'Data eksportu: ' + report.createdAt);
element(provenance, 'p', 'Rewizja źródła: ' + report.sourceRevision);
element(provenance, 'p', 'SHA-256 manifestu: ' + report.manifestSha256);
list(provenance, 'Ostrzeżenia raportu', report.warnings);
filter();
</script>
</body>
</html>
`
}
