import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { duelManeuver } from "../ruleCoverage";
import {
  prepareWarriorManeuver, warriorManeuverReviews, w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews,
} from "../warriorManeuvers";

const echo = toManeuverDefinition({
  id: "another-catalog-id",
  name: "Echo Ciosu",
  grade: 1,
  description: "Wybierasz kostkę i rzucasz dwiema takimi kostkami; bierzesz lepszy wynik.",
  castTime: "Standardowa",
  cooldown: 4,
  price: 9,
  tags: ["ofensywa"],
  structuredRequirements: [{
    kind: "anyOf", options: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: 2 },
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 2 },
    ],
  }],
});

describe("reviewed warrior maneuver descriptions", () =>
{
  it("recognizes an unassessed catalog row and preserves its other fields", () =>
  {
    const source = structuredClone(echo);
    const prepared = prepareWarriorManeuver(echo);
    expect(prepared).toEqual({ ...source, description: expect.any(String), warrior: "echo" });
    expect(prepared.description).not.toBe(source.description);
    expect(echo).toEqual(source);
  });

  it.each(warriorManeuverReviews)("accepts the original and the normalized description for $name $grade", review =>
  {
    const maneuver: ManeuverDefinition = {
      ...echo, name: review.name, grade: review.grade, description: review.original, castTime: review.castTime,
      cooldown: review.cooldown, cost: { castTime: review.castTime },
    };
    const prepared = prepareWarriorManeuver(maneuver);
    expect(prepared).toEqual({ ...maneuver, description: review.proposal, warrior: review.rule });
    expect(prepareWarriorManeuver(prepared)).toBe(prepared);
  });

  it("keeps the approved triggers, timing, and dice limits in the proposals", () =>
  {
    const proposalsFor = (rule: ManeuverDefinition["warrior"]) => warriorManeuverReviews
      .filter(review => review.rule === rule).map(review => review.proposal);

    for (const [index, proposal] of proposalsFor("revenge").entries())
    {
      expect(proposal).toContain(`+${index + 1} do obrażeń`);
      expect(proposal).toContain("Jeśli przeciwnik odebrał ci PŻ");
      expect(proposal).toContain("Kolejny Odwet przeciw temu samemu przeciwnikowi wymaga, by znów odebrał ci PŻ.");
    }
    for (const proposal of proposalsFor("guard"))
    {
      expect(proposal).toContain("Do końca rundy");
      expect(proposal).toContain("Fechtunku wraz z jego premią, bez premii do testu");
      expect(proposal).toContain("najbliższego własnego ataku fizycznego");
      expect(proposal).toContain("Kara obowiązuje także po końcu rundy. Zużywa ją również chybienie.");
    }

    expect(proposalsFor("zeal")[0]).toContain("+1 do obrażeń za każdą rzuconą kość broni i każdą rzuconą kość obrażeń");
    expect(proposalsFor("zeal")[0]).toContain("obie bronie oraz kości widmowe i dodatkowe");
    expect(proposalsFor("zeal")[0]).toContain("Premia sumuje się ze Skupieniem na Broni.");
    expect(proposalsFor("echo")[0]).toContain("Przed rzutem obrażeń");
    expect(proposalsFor("echo")[0]).toContain("wybierz jedną kość broni lub obrażeń");
    expect(proposalsFor("echo")[0]).toContain("użyj wyższego wyniku.");

    const limits = [
      "jedną kość obrażeń",
      "jedną kość broni lub jedną kość obrażeń",
      "kość broni i kość obrażeń",
      "dwie dowolne kości",
    ];
    for (const [index, proposal] of proposalsFor("preciseStrike").entries())
    {
      expect(proposal).toContain("Po rzucie obrażeń");
      expect(proposal).toContain(`przed rozliczeniem obrony, możesz przerzucić ${limits[index]}.`);
      expect(proposal).toContain("kości widmowe i dodatkowe");
      expect(proposal).toContain("Obowiązuje nowy wynik, nawet jeśli jest gorszy.");
    }
  });

  const changed: [string, Partial<ManeuverDefinition>][] = [
    ["description", { description: "Rzuć dwiema kośćmi za cały atak i dodaj oba wyniki." }],
    ["rank", { grade: 2 }],
    ["cooldown", { cooldown: 1 }],
    ["action time", { castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa" } }],
    ["action cost", { cost: { castTime: "Standardowa", essence: 1 } }],
    ["mechanical requirements", { hardRequirements: [{ kind: "shield" }] }],
  ];

  it.each(changed)("omits the rule after a change to its %s", (_, patch) =>
  {
    const source = { ...echo, ...patch };
    const prepared = prepareWarriorManeuver(source);
    expect(prepared).toEqual({
      ...source, simulatable: false, unsupportedReason: expect.any(String),
    });
  });

  it("removes a snapshot marker if the maneuver is rebuilt with changed timing", () =>
  {
    const source = { ...prepareWarriorManeuver(echo), cooldown: 5 };
    const prepared = prepareWarriorManeuver(source);
    expect(prepared).not.toHaveProperty("warrior");
    expect(prepared.simulatable).toBe(false);
  });

  it("leaves an unrelated family alone even with identical text and timing", () =>
  {
    const source = { ...echo, name: "Widmowe Echo Ciosu" };
    expect(prepareWarriorManeuver(source)).toBe(source);
  });

  it.each([
    { effects: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }] },
    { simulatable: false, unsupportedReason: "Wyłączone w katalogu." },
    { simulatable: true },
    { unsupportedReason: "Do ponownego sprawdzenia." },
  ] satisfies Partial<ManeuverDefinition>[])("preserves authored effects and assessment %j", patch =>
  {
    const source = { ...echo, ...patch };
    expect(prepareWarriorManeuver(source)).toBe(source);
  });
});

describe("W9 warrior maneuver descriptions", () =>
{
  it("covers the reviewed ranks only", () =>
  {
    expect(w9WarriorManeuverReviews.map(({ name, grade }) => [name, grade])).toEqual([
      ["Nagła Zasłona", 1], ["Nagła Zasłona", 2], ["Nagła Zasłona", 3],
      ["Przebijające Uderzenie", 1], ["Przebijające Uderzenie", 2], ["Przebijające Uderzenie", 3],
      ["Tajna Garda", 1],
      ["Zamaszysty Cios", 1], ["Zamaszysty Cios", 2], ["Zamaszysty Cios", 3],
    ]);
  });

  it.each(w9WarriorManeuverReviews)("projects $name $grade in a new snapshot", review =>
  {
    const source = toManeuverDefinition({
      ...echo, name: review.name, grade: review.grade, description: review.original, castTime: review.castTime,
      cooldown: review.cooldown, structuredRequirements: [...review.structuredRequirements],
    });
    const before = structuredClone(source);
    const prepared = prepareWarriorManeuver(source);
    const omission = review.rule === "sweepingStrike"
      ? { simulatable: false, unsupportedReason: expect.stringContaining("Pojedynek 1:1 nie obsługuje wielu celów") }
      : {};

    expect(prepared).toEqual({ ...before, description: review.proposal, warrior: review.rule, ...omission });
    expect(prepareWarriorManeuver({ ...source, description: review.proposal })).toEqual(prepared);
    expect(prepareWarriorManeuver(prepared)).toBe(prepared);
    expect(source).toEqual(before);
  });

  it("records the approved triggers, timing, and rank-specific outcomes", () =>
  {
    for (const { proposal, grade, rule } of w9WarriorManeuverReviews)
    {
      if (rule === "suddenCover")
      {
        expect(proposal).toContain("Gdy używasz tarczy, raz na walkę");
        expect(proposal).toContain("na atak, który możesz zablokować, albo na fizyczny atak strzelecki.");
        expect(proposal).toContain("Do końca rundy dodaj +1 do testów Refleksu przeciw fizycznym atakom strzeleckim");
        expect(proposal).toContain(`+${grade} do zwykłego bloku tarczy przeciw atakom, które można zablokować.`);
      }
      if (rule === "piercingStrike")
      {
        expect(proposal).toContain("Przy ciosie wręcz");
        if (grade === 1)
          expect(proposal).toContain("Obrońca używa Fechtunku.");
        else
        {
          expect(proposal).toContain(`z premią +${grade - 1}`);
          expect(proposal).toContain("Obrońca przed rzutem wybiera Fechtunek lub Fortel.");
        }
        expect(proposal).toContain("do obrażeń tego ciosu 1 za każde pełne 2 punkty przewagi.");
        expect(proposal).toContain("Przy remisie lub przegranej wykonaj zwykły cios.");
      }
      if (rule === "secretGuard")
      {
        expect(proposal).toContain("Raz na walkę podwój do końca rundy całą aktualną wartość parowania, łącznie z premiami.");
        expect(proposal).toContain("Od wyniku odejmij punkty parowania wykorzystane już w tej rundzie.");
      }
      if (rule === "sweepingStrike")
      {
        expect(proposal).toContain(grade === 1 ? "2 cele w zasięgu" : `od 2 do ${grade + 1} celów w zasięgu`);
        expect(proposal).toContain("Rzuć kośćmi broni i obrażeń raz dla wszystkich celów. Ustal wspólną losową kolejność kości.");
        expect(proposal).toContain("ile wynosi jego Niewrażliwość.");
        expect(proposal).toContain("Przy odrzucaniu pomiń kości widmowe. Wraz z odrzuconymi kośćmi usuń ich premie i krytyki.");
        expect(proposal).toContain("podziel jego utratę PŻ przez dwa i zaokrąglij w dół.");
      }
    }
  });

  it("requires the reviewed W9 catalog requirements and accepts them in either order", () =>
  {
    const review = w9WarriorManeuverReviews.find(rank => rank.rule === "secretGuard")!;
    const source = toManeuverDefinition({
      ...echo, name: review.name, grade: review.grade, description: review.original, castTime: review.castTime,
      cooldown: review.cooldown, structuredRequirements: [...review.structuredRequirements].reverse(),
    });
    expect(prepareWarriorManeuver(source).warrior).toBe("secretGuard");

    const changed = { ...source, structuredRequirements: source.structuredRequirements!.slice(0, 1) };
    const omitted = prepareWarriorManeuver(changed);
    expect(omitted).not.toHaveProperty("warrior");
    expect(omitted).toMatchObject({ simulatable: false, description: review.original, unsupportedReason: expect.any(String) });
  });
});

describe("W10 warrior maneuver descriptions", () =>
{
  it("covers the eleven reviewed ranks only", () =>
  {
    expect(w10WarriorManeuverReviews.map(({ name, grade }) => [name, grade])).toEqual([
      ["Rycerski Ruch", 1], ["Zakuty W Stal", 1],
      ["Atak Tarczą", 1], ["Atak Tarczą", 2], ["Atak Tarczą", 3],
      ["Podkulenie Ogona", 1], ["Podkulenie Ogona", 2], ["Podkulenie Ogona", 3],
      ["Garda Pięściarza", 1], ["Garda Pięściarza", 2], ["Garda Pięściarza", 3],
    ]);
  });

  it.each(w10WarriorManeuverReviews)("projects $name $grade in a new snapshot", review =>
  {
    const source = w10Definition(review);
    const before = structuredClone(source);
    const prepared = duelManeuver(source);

    expect(prepared).toEqual({ ...before, description: review.proposal, warrior: review.rule });
    expect(duelManeuver({ ...source, description: review.proposal })).toEqual(prepared);
    expect(duelManeuver(prepared)).toBe(prepared);
    expect(source).toEqual(before);
  });

  it("withholds the rule when either of the reviewed requirements changes", () =>
  {
    const review = w10WarriorManeuverReviews.find(rank => rank.rule === "steelClad")!;
    const source = w10Definition(review);
    for (const requirement of review.structuredRequirements)
    {
      const prepared = duelManeuver({ ...source, structuredRequirements: [requirement] });
      expect(prepared).not.toHaveProperty("warrior");
      expect(prepared).toMatchObject({ simulatable: false, description: review.original, unsupportedReason: expect.any(String) });
    }
  });

  it("discards a marker supplied by an unreviewed catalog record", () =>
  {
    const review = w10WarriorManeuverReviews.find(rank => rank.rule === "knightlyMove")!;
    const raw = { ...w10Definition(review), description: "Dodaje 2 kości broni.", warrior: review.rule };
    const definition = toManeuverDefinition(raw);
    expect(definition).not.toHaveProperty("warrior");
    const prepared = duelManeuver(definition);
    expect(prepared).not.toHaveProperty("warrior");
    expect(prepared.simulatable).toBe(false);
  });
});

function w10Definition(review: typeof w10WarriorManeuverReviews[number]): ManeuverDefinition
{
  return toManeuverDefinition({
    ...echo, name: review.name, grade: review.grade, description: review.original, castTime: review.castTime,
    cooldown: review.cooldown,
    structuredRequirements: review.structuredRequirements.length ? [...review.structuredRequirements].reverse() : undefined,
  });
}

describe("W12 warrior maneuver descriptions", () =>
{
  it("covers the fourteen reviewed ranks and snapshot rules", () =>
  {
    expect(w12WarriorManeuverReviews.map(({ name, grade, rule }) => [name, grade, rule])).toEqual([
      ["Pewny Cios", 1, "sureBlow"],
      ["Pewny Strzał", 1, "sureShot"], ["Stabilny Strzał", 1, "steadyShot"],
      ["Ustawiczne Ciosy", 1, "relentlessBlows"], ["Ustawiczne Ciosy", 2, "relentlessBlows"], ["Ustawiczne Ciosy", 3, "relentlessBlows"],
      ["Finta", 1, "feint"], ["Finta", 2, "feint"], ["Finta", 3, "feint"],
      ["Podstępne Kopnięcie", 1, "trickKick"],
      ["Rozpłatanie", 1, "cleave"], ["Rozpłatanie", 2, "cleave"], ["Rozpłatanie", 3, "cleave"],
      ["Szczwany Ruch", 1, "cunningMove"],
    ]);
  });

  it.each(w12WarriorManeuverReviews)("projects $name $grade in a new snapshot without changing the catalog", review =>
  {
    const source = w12Definition(review);
    const before = structuredClone(source);
    const prepared = duelManeuver(source);
    expect(prepared).toEqual({ ...before, description: review.proposal, warrior: review.rule });
    expect(duelManeuver({ ...before, description: review.proposal })).toEqual(prepared);
    expect(duelManeuver(prepared)).toBe(prepared);
    expect(source).toEqual(before);
  });

  it.each(w12WarriorManeuverReviews)("quarantines altered $name $grade snapshots", review =>
  {
    const source = duelManeuver(w12Definition(review));
    const drift: Partial<ManeuverDefinition>[] = [
      { description: review.proposal + " Premia obejmuje również inne cele." },
      { grade: 4 },
      { cooldown: review.cooldown + 1 },
      { castTime: "Pełnorundowa", cost: { castTime: "Pełnorundowa" } },
      { cost: { castTime: "Pełnorundowa" } },
      { cost: { castTime: review.castTime, essence: 0 } },
      { hardRequirements: [{ kind: "shield" }] },
      {
        structuredRequirements: review.structuredRequirements.length ? [] : [
          { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 1 },
        ],
      },
    ];

    for (const patch of drift)
    {
      const altered = { ...source, ...patch };
      const omitted = duelManeuver(altered);
      expect(omitted).not.toHaveProperty("warrior");
      expect(omitted).toMatchObject({
        description: altered.description, simulatable: false, unsupportedReason: expect.any(String),
      });
    }
  });

  it("keeps explicitly authored effects and rejects a catalog-supplied snapshot marker", () =>
  {
    const review = w12WarriorManeuverReviews.find(rank => rank.rule === "cleave")!;
    const record = {
      ...w12Definition(review), warrior: review.rule, simulatable: true,
      effects: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }],
    } satisfies ManeuverDefinition;
    const source = toManeuverDefinition(record);
    expect(source).not.toHaveProperty("warrior");
    expect(duelManeuver(source)).toBe(source);
  });
});

function w12Definition(review: typeof w12WarriorManeuverReviews[number]): ManeuverDefinition
{
  return toManeuverDefinition({
    ...echo, name: review.name, grade: review.grade, description: review.original, castTime: review.castTime,
    cooldown: review.cooldown,
    structuredRequirements: review.structuredRequirements.length ? [...review.structuredRequirements] : undefined,
  });
}
