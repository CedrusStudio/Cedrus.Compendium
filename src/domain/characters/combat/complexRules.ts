import type { Perk } from "../Perk";
import { followUpStrikeDamageGrade } from "./followUpStrike";

type Source = Pick<Perk, "name" | "description" | "grade">;
type Kind = "Maneuver" | "Stance" | "State" | "Perk";
export type ComplexRule = {
  area: "opponent" | "variant" | "doubles" | "cover" | "group" | "critical" | "cost";
  support: "modeled" | "partial" | "manual";
  reason: string;
};

export type RuleNote = Omit<ComplexRule, "area"> & { name: string; grade: number; area: ComplexRule["area"] | "unmapped" };
export type EventPerks = { riposte?: number; steelResistance?: number; followUpStrike?: number };

function originalPerkText(name: string, rank: number): string | undefined
{
  if (!Number.isInteger(rank) || rank < 1 || rank > 3) return;
  switch (name)
  {
    case "Riposta": return `Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje ${rank}dmg na następną turę przeciw temu przeciwnikowi.`;
    case "Stalowy Opór": return `Po wygranym teście siłowym wymuszonym przez przeciwnika dodaje ${rank} redukcji na najbliższy atak względem tego przeciwnika.`;
    case "Cios za ciosem": return `Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń k${2 * followUpStrikeDamageGrade(rank)!}.`;
  }
}

function eventPerk(perk: Source, area: "doubles" | "opponent", reason: string): ComplexRule
{
  const original = originalPerkText(perk.name, perk.grade);
  const text = perk.description?.trim().replace(/\s+/g, " ");
  if (!original || text !== original)
    return { area, support: "manual", reason: "Inna ranga lub treść niż w sprawdzonym wpisie. Do czasu weryfikacji pominięto premię." };
  return { area, support: area === "opponent" ? "modeled" : "partial", reason };
}

/** A closed list of reviewed families. Text can veto an effect but cannot create one. */
export function reviewComplexRule(kind: Kind, record: Source): ComplexRule | undefined
{
  const { name, grade } = record;
  switch (kind)
  {
    case "Perk":
      switch (name)
      {
        case "Riposta": return eventPerk(record, "opponent", `Po przegranym wymuszonym teście Fechtunku dodaj +${grade} do każdego trafionego ataku fizycznego przeciw temu przeciwnikowi w następnej własnej turze. Przepada także przy utracie tury.`);
        case "Stalowy Opór": return eventPerk(record, "opponent", `Po wygranym wymuszonym teście Siły zyskujesz +${grade} redukcji przeciw najbliższemu atakowi tego przeciwnika, także bieżącemu ciosowi. Chybienie zużywa premię.`);
        case "Cios za ciosem": return eventPerk(record, "doubles", "Lab dolicza kość obrażeń za jedną parę na tej samej broni wręcz. Trójki, wiele par i pary między broniami wymagają ręcznego rozliczenia.");
        case "Specjalizacja w Manewrach": return { area: "cost", support: "manual", reason: "Brak wskazania konkretnego manewru. Lab pozostawia zapisany czas odnowienia." };
      }
      break;
    case "Maneuver":
      switch (name)
      {
        case "Jager": return { area: "variant", support: "manual", reason: "Trzeba wybrać kość i obniżyć tylko test trafienia. Przykładów z opisu nie doliczono jako osobnych trafień." };
        case "Błyskawiczny Cios": return { area: "variant", support: "manual", reason: "Gracz wybiera, ile inicjatywy oddaje za obrażenia. Lab nie obniża inicjatywy i nie dodaje premii." };
        case "Assassynacja": return { area: "critical", support: "manual", reason: "Zamiana siły krytyka na kość obrażeń wymaga odrębnego rozliczenia. Lab zachowuje zwykły krytyk." };
        case "Potok Cienia": return { area: "group", support: "manual", reason: "Wymaga testu dystansowego i wyboru do trzech celów. Pominięto gwarantowane obrażenia jednego celu." };
        case "Opoka Zimna": return { area: "group", support: "manual", reason: "Trzeba wskazać każdego atakującego w promieniu trzech kroków. Lab pomija obrażenia i powiązaną odporność." };
        case "Poznanie Wzorca": return { area: "opponent", support: "manual", reason: "Brak przeliczenia utraconych HP od konkretnego celu na unik w następnej rundzie. Pominięto stały unik." };
        case "Elastyczne Ścięgna": return { area: "opponent", support: "manual", reason: "Niewrażliwość dotyczy jednego wybranego przeciwnika. Pominięto nieograniczoną premię własną." };
        case "Wieczny Gniew": return { area: "opponent", support: "manual", reason: "Wymaga rozpoznania celu zemsty i osobnego kosztu zdrowia. Lab pomija oba rzuty, aby nie zranić przeciwnika kosztem wykonawcy." };
        case "Wyrównanie": return { area: "critical", support: "manual", reason: "Brak zamiany krytycznego pudła na trafienie. Pominięto również powiązaną premię." };
        case "Wezwanie Do Natarcia": return { area: "group", support: "manual", reason: "Premia sojuszników do szarży i inicjatywy wymaga grupy. Usunięto z pojedynku pozorne trafienie przeciwnika." };
        case "Manifestacja Hir'er'deno": return { area: "group", support: "manual", reason: "Aura obejmuje wszystkich w promieniu sześciu kroków. Bez położenia uczestników Lab pomija jej obrażenia." };
        case "Stadne Wycie": return { area: "group", support: "manual", reason: "Brak składu stada i jego limitu użycia. Pominięto także premię własną. Pojedynek nie mierzy skuteczności stada." };
      }
      break;
    case "Stance":
      switch (name)
      {
        case "Postawa Wojmistrza": return { area: "variant", support: "partial", reason: grade === 1 ? "Stała premia do obrażeń i redukcji." : "Przed wejściem trzeba wybrać jeden wariant obrażeń i redukcji." };
        case "Ściana z tarcz": return { area: "cover", support: "manual", reason: "Brak lewej i prawej osłony oraz ustawienia tarczy. Lab pomija premię obronną, unieruchomienie i zmianę obrony przed ostrzałem." };
        case "Postawa Balansu": return { area: "cost", support: "manual", reason: "Lab nie rozlicza kosztu manewrów Harmonii. Zniżka wymaga ręcznego rozliczenia." };
      }
  }
}

export function readEventPerks(perks: readonly Perk[] = []): { ranks: EventPerks; notes: RuleNote[] }
{
  const ranks: EventPerks = {};
  const notes: RuleNote[] = [];
  for (const perk of perks)
  {
    const rule = reviewComplexRule("Perk", perk);
    if (!rule) continue;
    const { name, grade } = perk;
    notes.push({ name, grade, ...rule });
    if (rule.support === "manual") continue;
    const field = name === "Riposta" ? "riposte" : name === "Stalowy Opór" ? "steelResistance" : "followUpStrike";
    ranks[field] = Math.max(ranks[field] ?? 0, grade);
  }
  const highest = notes.filter((note, index) => {
    if (note.support === "manual") return true;
    return !notes.some((other, otherIndex) => other.name === note.name && other.support !== "manual"
      && (other.grade > note.grade || (other.grade === note.grade && otherIndex < index)));
  });
  return { ranks, notes: highest };
}
