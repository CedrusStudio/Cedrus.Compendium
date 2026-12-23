import { describe, expect, it } from "vitest";
import { defaultManeuver } from "@/domain/characters/combat/Maneuver";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { makeOffense, makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { duelManeuver } from "../../engine/ruleCoverage";
import { canReplay, isDuel6CompatibleSnapshot, reproduceFight } from "../reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION, type SavedSimulationConfiguration } from "../SavedSimulation";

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
  it.each(["duel-6", "duel-7", "duel-8", COMBAT_RULES_VERSION])("resolves inability to fight under %s", rulesVersion =>
  {
    const saved = legacyConfiguration();
    saved.rulesVersion = rulesVersion;
    saved.a.maneuvers = [{ ...legacyZeal, effects: [{ type: "control", control: "stun", duration: 1 }] }];
    const log = reproduceFight(saved, 3);
    const attack = log.events.find(e => e.kind === "attack");
    expect(attack?.actorId).toBe(saved.a.id);
    expect(attack?.advantageDie).toBe(rulesVersion === COMBAT_RULES_VERSION ? "leadingWeapon" : undefined);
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

  it.each(["duel-7", "duel-8", COMBAT_RULES_VERSION])("replays the frozen W8 marker after serialization for %s", rulesVersion =>
  {
    const legacy = legacyConfiguration();
    const saved: SavedSimulationConfiguration = {
      ...legacy,
      rulesVersion,
      a: { ...legacy.a, maneuvers: [duelManeuver(legacyZeal)] },
    };
    const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(saved));

    expect(COMBAT_RULES_VERSION).toBe("duel-9");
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

  it.each([DUEL_6_RULES_VERSION, "duel-7", "duel-8", COMBAT_RULES_VERSION])("rejects colliding or empty participant IDs for %s", rulesVersion =>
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
    expect(usesCover(COMBAT_RULES_VERSION)).toBe(false);
  });

  it.each([undefined, "duel-5", "duel-10"])("does not replay the unsupported version %s", rulesVersion =>
  {
    expect(canReplay({ ...legacyConfiguration(), rulesVersion })).toBe(false);
  });
});
