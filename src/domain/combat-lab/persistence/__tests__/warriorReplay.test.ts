import { describe, expect, it } from "vitest";
import { defaultManeuver } from "@/domain/characters/combat/Maneuver";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { makeOffense, makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { duelManeuver } from "../../engine/ruleCoverage";
import { canReplay, isDuel6CompatibleSnapshot, reproduceFight } from "../reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION, DUEL_9_RULES_VERSION, DUEL_14_RULES_VERSION, DUEL_18_RULES_VERSION, type SavedSimulationConfiguration } from "../SavedSimulation";

const legacyZeal = toManeuverDefinition({
  ...defaultManeuver,
  id: "zeal",
  name: "Zapał Wojownika",
  cooldown: 4,
  description: "Dodaje +1 do obrażeń kości broni i kości obrażeń.",
});

function legacyConfiguration(): SavedSimulationConfiguration
{
  return {
    rulesVersion: DUEL_6_RULES_VERSION,
    a: { ...makeSnapshot("card:A", {
      initiativeValue: 30, offense: makeOffense("sword", 2, 1), maneuvers: [legacyZeal],
    }), sourceCharacterId: "card" },
    b: { ...makeSnapshot("card:B"), sourceCharacterId: "card" },
    count: 1,
    seedStart: 0,
    maxRounds: 1,
    policyA: { name: "scripted", sequence: [legacyZeal.name] },
  };
}

describe("W8 saved combat replay", () =>
{
  it.each(["duel-6", "duel-7", "duel-8", DUEL_9_RULES_VERSION, DUEL_14_RULES_VERSION, COMBAT_RULES_VERSION])("resolves inability to fight under %s", rulesVersion =>
  {
    const saved = legacyConfiguration();
    saved.rulesVersion = rulesVersion;
    saved.a.maneuvers = [{ ...legacyZeal, effects: [{ type: "control", control: "stun", duration: 1 }] }];
    const log = reproduceFight(saved, 3);
    const attack = log.events.find(e => e.kind === "attack");
    expect(attack?.actorId).toBe(saved.a.id);
    const supportsIncapacity = rulesVersion === DUEL_9_RULES_VERSION || rulesVersion === DUEL_14_RULES_VERSION || rulesVersion === COMBAT_RULES_VERSION;
    expect(attack?.advantageDie).toBe(supportsIncapacity ? "leadingWeapon" : undefined);
  });

  it("replays duel-6 using its frozen effects without projecting a matching legacy description", () =>
  {
    const saved = legacyConfiguration();

    expect(canReplay(saved)).toBe(true);
    const { events } = reproduceFight(saved, saved.seedStart);
    expect(events.some(event => event.kind === "maneuver")).toBe(false);
    expect(events.find(event => event.kind === "attack")).toMatchObject({
      kind: "attack", actorId: "card:A", targetId: "card:B", raw: 2,
    });
  });

  it.each(["duel-7", "duel-8", DUEL_9_RULES_VERSION, DUEL_14_RULES_VERSION, "duel-17", DUEL_18_RULES_VERSION, COMBAT_RULES_VERSION])("replays the frozen W8 marker after serialization for %s", rulesVersion =>
  {
    const legacy = legacyConfiguration();
    const saved: SavedSimulationConfiguration = {
      ...legacy,
      rulesVersion,
      a: { ...legacy.a, maneuvers: [duelManeuver(legacyZeal)] },
    };
    const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(saved));

    expect(COMBAT_RULES_VERSION).toBe("duel-23");
    expect(canReplay(restored)).toBe(true);
    const { events } = reproduceFight(restored, restored.seedStart);
    expect(events.find(event => event.kind === "maneuver")).toMatchObject({ maneuverId: legacyZeal.id });
    expect(events.find(event => event.kind === "attack")).toMatchObject({
      kind: "attack", actorId: "card:A", targetId: "card:B", raw: 4,
      warriorDice: { zeal: { dice: 2, bonus: 2 } },
    });
  });

  it.each(["a", "b"] as const)("rejects a warrior marker on side %s of a duel-6 replay", side =>
  {
    const saved = legacyConfiguration();
    saved[side] = { ...saved[side], maneuvers: [duelManeuver(legacyZeal)] };

    expect(isDuel6CompatibleSnapshot(saved[side])).toBe(false);
    expect(canReplay(saved)).toBe(false);
    expect(() => reproduceFight(saved, saved.seedStart)).toThrow(/rules version/);
  });

  it.each(["suddenCover", "secretGuard", "piercingStrike", "sweepingStrike"] as const)(
    "never interprets the new %s marker as part of a duel-7 replay", warrior =>
    {
      const old = legacyConfiguration();
      const withW9 = { ...old.a, maneuvers: [{ ...legacyZeal, warrior }] };
      expect(canReplay({ ...old, rulesVersion: "duel-7", a: withW9 })).toBe(false);
      expect(canReplay({ ...old, rulesVersion: "duel-7", b: { ...withW9, id: "third" } })).toBe(false);
    },
  );

  it.each([DUEL_6_RULES_VERSION, "duel-7", "duel-8", DUEL_9_RULES_VERSION, DUEL_14_RULES_VERSION, COMBAT_RULES_VERSION])("rejects colliding or empty participant IDs for %s", rulesVersion =>
  {
    const saved = { ...legacyConfiguration(), rulesVersion };

    expect(canReplay({ ...saved, b: { ...saved.b, id: saved.a.id } })).toBe(false);
    expect(canReplay({ ...saved, b: { ...saved.b, id: "" } })).toBe(false);
  });

  it.each(["knightlyMove", "steelClad", "shieldAttack", "tailTuck", "boxerGuard"] as const)(
    "rejects W10 %s in archived snapshots on either side", warrior =>
    {
      const old = legacyConfiguration();
      for (const rulesVersion of ["duel-7", "duel-8"])
      {
        const updated = { ...old.a, maneuvers: [{ ...legacyZeal, warrior }] };
        expect(canReplay({ ...old, rulesVersion, a: updated })).toBe(false);
        expect(canReplay({ ...old, rulesVersion, b: { ...updated, id: "third" } })).toBe(false);
      }
    },
  );

  it.each(["duel-6", "duel-7", "duel-8"])("rejects a mismatched unarmed declaration from %s", rulesVersion =>
  {
    const saved = legacyConfiguration();
    saved.a.unarmedOffenseId = saved.a.offenses[0]!.id;
    expect(canReplay({ ...saved, rulesVersion })).toBe(false);
  });

  it("preserves cover spending on an unreachable shot only in a frozen duel-8 replay", () =>
  {
    const saved = legacyConfiguration();
    saved.a = makeSnapshot("shooter", { offense: makeOffense("bow", 1, 2), attackKind: "rangedPhysical", precisionValue: 25 });
    saved.b = { ...makeSnapshot("shield", { maneuvers: [{
      ...legacyZeal, warrior: "suddenCover", castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa" },
      name: "Nagła Zasłona", cooldown: 0,
    }] }), usesShield: true };
    saved.policyB = { name: "value" };
    const usesCover = (rulesVersion: string) => reproduceFight({ ...saved, rulesVersion }, 42).events.some(e => e.kind === "reaction");
    expect(usesCover("duel-8")).toBe(true);
    expect(usesCover(DUEL_9_RULES_VERSION)).toBe(false);
    expect(usesCover(COMBAT_RULES_VERSION)).toBe(false);
  });

  it.each([{ unarmedDamageDiceOmitted: 1 }, { balanceVariant: true }] as const)(
    "rejects W11 snapshot fields from every earlier rules version (%j)", w11Field =>
    {
      const saved = legacyConfiguration();
      const a = { ...saved.a, ...w11Field };
      const b = { ...saved.b, ...w11Field };
      for (const rulesVersion of [DUEL_6_RULES_VERSION, "duel-7", "duel-8", DUEL_9_RULES_VERSION])
      {
        expect(canReplay({ ...saved, rulesVersion, a })).toBe(false);
        expect(canReplay({ ...saved, rulesVersion, b })).toBe(false);
      }
      expect(canReplay({ ...saved, rulesVersion: COMBAT_RULES_VERSION, a, b })).toBe(true);
    },
  );

  it("keeps frozen pre-W11 bonuses when a reaction staggered the attacker", () =>
  {
    const saved = legacyConfiguration();
    saved.a.maneuvers = [duelManeuver(legacyZeal)];
    saved.b.maneuvers = [toManeuverDefinition({
      ...defaultManeuver, id: "counter", name: "Kontra", castTime: "Natychmiastowa",
      effects: [{ type: "status", status: "stagger", duration: 1 }],
    })];
    saved.policyB = { name: "scripted", sequence: ["Kontra"] };
    const attack = (rulesVersion: string) => reproduceFight({ ...saved, rulesVersion }, saved.seedStart)
      .events.find(e => e.kind === "attack" && e.actorId === saved.a.id);

    for (const rulesVersion of ["duel-7", "duel-8", DUEL_9_RULES_VERSION])
      expect(attack(rulesVersion)).toMatchObject({ staggered: true, warriorDice: { zeal: { dice: 1, bonus: 1 } } });
    expect(attack(COMBAT_RULES_VERSION)).toMatchObject({ staggered: true });
    expect(attack(COMBAT_RULES_VERSION)).not.toHaveProperty("warriorDice");
  });

  it("replays the original W10 dice pools for a frozen unarmed profile", () =>
  {
    const saved = legacyConfiguration();
    saved.rulesVersion = DUEL_9_RULES_VERSION;
    saved.a.unarmedOffenseId = saved.a.defaultOffenseId;
    saved.a.offenses[0]!.damageBonus = { amount: 1, grade: 3, bonus: 2, isPhantom: false };
    const withoutDamageDice = structuredClone(saved);
    withoutDamageDice.a.offenses[0]!.damageBonus.amount = 0;
    const attacks = (configuration: SavedSimulationConfiguration) => reproduceFight(configuration, saved.seedStart)
      .events.filter(e => e.kind === "attack");

    const [opening, response] = attacks(saved);
    expect(opening?.raw).toBeGreaterThan(attacks(withoutDamageDice)[0]!.raw);
    expect(response?.advantageDie).toBe("leadingWeapon");
  });

  it.each(["duel-6", "duel-14", "duel-15"])("does not backdate an inclusive round clock to %s", rulesVersion =>
  {
    const saved = legacyConfiguration();
    saved.a.maneuvers = [{ ...legacyZeal, effects: [
      { type: "stat", mode: "self", duration: 2, roundsIncludingCurrent: true, resistance: 3 },
    ] }];
    expect(canReplay({ ...saved, rulesVersion: COMBAT_RULES_VERSION })).toBe(true);
    expect(canReplay({ ...saved, rulesVersion })).toBe(false);
    expect(() => reproduceFight({ ...saved, rulesVersion }, 33)).toThrow(/matching rules version/);
  });

  it("preserves duel-18 profile maneuvers and crossbow reload", () =>
  {
    const saved = legacyConfiguration();
    saved.a = {
      ...saved.a, attackKind: "rangedPhysical", reloadAfterShot: true,
      maneuvers: [{ ...legacyZeal, name: "Precyzyjny Strzał", warrior: "preciseShot" }],
    };
    saved.policyA = { name: "scripted", sequence: ["Precyzyjny Strzał"] };
    saved.maxRounds = 2;
    const frozen = { ...saved, rulesVersion: DUEL_18_RULES_VERSION };
    expect(canReplay(frozen)).toBe(true);
    expect(reproduceFight(frozen, 55)).toEqual(reproduceFight({ ...saved, rulesVersion: COMBAT_RULES_VERSION }, 55));
    expect(reproduceFight(frozen, 55).events.filter(e => e.kind === "rangedAttack")).toHaveLength(1);
    expect(canReplay({ ...saved, rulesVersion: "duel-17" })).toBe(false);
  });

  it.each(["elusiveness", "instinctiveAttack"] as const)("reserves %s for duel-19 and later", warrior =>
  {
    const saved = legacyConfiguration();
    const marked = { ...saved.a, maneuvers: [{ ...legacyZeal, warrior }] };
    for (const rulesVersion of [DUEL_18_RULES_VERSION, "duel-17"])
    {
      expect(canReplay({ ...saved, rulesVersion, a: marked })).toBe(false);
      expect(canReplay({ ...saved, rulesVersion, b: { ...marked, id: saved.b.id } })).toBe(false);
    }
    expect(canReplay({ ...saved, rulesVersion: COMBAT_RULES_VERSION, a: marked })).toBe(true);
  });

  it.each(["snakeMove", "wingSpread", "vampireBarrier", "devilAegis"] as const)("rejects %s in earlier rules", warrior =>
  {
    const saved = legacyConfiguration();
    const marked = { ...saved.a, maneuvers: [{ ...legacyZeal, warrior }] };
    for (const rulesVersion of ["duel-19", DUEL_18_RULES_VERSION, "duel-17", "duel-6"])
    {
      expect(canReplay({ ...saved, rulesVersion, a: marked })).toBe(false);
      expect(canReplay({ ...saved, rulesVersion, b: { ...marked, id: saved.b.id } })).toBe(false);
    }
  });

  it.each([undefined, "duel-5", "duel-24"])("does not replay the unsupported version %s", rulesVersion =>
  {
    expect(canReplay({ ...legacyConfiguration(), rulesVersion })).toBe(false);
  });
});
