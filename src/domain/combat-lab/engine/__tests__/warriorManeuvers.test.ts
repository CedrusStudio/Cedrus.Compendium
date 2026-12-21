import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { prepareWarriorManeuver, warriorManeuverReviews } from "../warriorManeuvers";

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
