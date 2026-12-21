import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter, type Character } from "@/domain/characters/Character";
import type { CastTime } from "@/domain/characters/Castable";
import { defaultPerk } from "@/domain/characters/Perk";
import type { Defense } from "@/domain/characters/combat/Defense";
import { defaultManeuver, type Maneuver } from "@/domain/characters/combat/Maneuver";
import type { Offense } from "@/domain/characters/combat/Offense";
import { basicAttackPolicy, scriptedPolicy } from "../ai/policy";
import type { CombatEvent } from "../CombatLog";
import { toCombatantSnapshot } from "../CombatantSnapshot";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense } from "./engineFixtures";

function sourceManeuver(name: string, grade: number, castTime: CastTime, cooldown: number, description: string): Maneuver
{
  return { ...defaultManeuver, id: `${name}-${grade}`, name, grade, castTime, cooldown, description };
}

const revenge = (grade: number) => sourceManeuver("Odwet", grade, "Standardowa", 3,
  `Dodaje +${grade} do obrażeń ataku wymierzonego w osobę, która zadała obrażenia podmiotowi (po redukcji).`);
const guard = (grade: number) => sourceManeuver("Garda", grade, "Natychmiastowa", 8 - grade,
  "Dodaje fechtunek do parowania, zabiera tyle samo obrażeń w następnym ataku.");
const zeal = sourceManeuver("Zapał Wojownika", 1, "Standardowa", 4,
  "Dodaje +1 do obrażeń kości broni i kości obrażeń.");
const echo = sourceManeuver("Echo Ciosu", 1, "Standardowa", 4,
  "Wybierasz kostkę i rzucasz dwiema takimi kostkami; bierzesz lepszy wynik.");
const preciseStrike = [
  "Możesz przerzucić jedną kość obrażeń.",
  "Możesz przerzucić jedną kość broni lub jedną kość obrażeń.",
  "Możesz przerzucić kość broni i kość obrażeń.",
  "Możesz przerzucić dwie dowolne kości.",
].map((description, index) => sourceManeuver("Precyzyjny Cios", index + 1, "Nadnatychmiastowa", 8, description));

function flatOffense(bonus: number): Offense
{
  const offense = makeOffense("offense", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

function fighter(id: string, options: {
  first?: boolean;
  offense?: Offense;
  defense?: Defense;
  maneuvers?: Maneuver[];
  barrier?: number;
} = {}): Character
{
  const character = CreateEmptyCharacter({ name: id, shortName: id, tags: [], description: "" });
  const offense = options.offense ?? flatOffense(10);
  const defense = options.defense ?? makeDefense("defense");
  return {
    ...character,
    id,
    name: id,
    attributes: {
      ...character.attributes,
      initiative: { grade: 1, value: options.first ? 30 : 0, bonus: 0, testBonus: 0 },
      fencing: { grade: 3, value: 5, bonus: 2, testBonus: 4 },
    },
    health: { ...character.health, vitality: 200, barrier: options.barrier ?? 0 },
    perks: [],
    powers: [],
    stances: [],
    states: [],
    offenses: [offense],
    defaultOffenseId: offense.id,
    defenses: [defense],
    defaultDefenseId: defense.id,
    maneuvers: options.maneuvers ?? [],
  };
}

function attacks(events: CombatEvent[], actorId: string)
{
  return events.filter(event => event.kind === "attack").filter(event => event.actorId === actorId);
}

describe("W8 roster from character selection", () =>
{
  it("recognizes the twelve reviewed W1 ranks without modifying the source character", () =>
  {
    const reviewed = [
      ...[1, 2, 3].map(grade => [revenge(grade), "revenge"] as const),
      ...[1, 2, 3].map(grade => [guard(grade), "guard"] as const),
      [zeal, "zeal"] as const,
      [echo, "echo"] as const,
      ...preciseStrike.map(maneuver => [maneuver, "preciseStrike"] as const),
    ];
    const character = fighter("warrior", { maneuvers: reviewed.map(([maneuver]) => maneuver) });
    const before = structuredClone(character);

    const snapshot = toCombatantSnapshot(character);

    expect(snapshot.maneuvers).toMatchObject(reviewed.map(([maneuver, warrior]) => ({
      id: maneuver.id,
      grade: maneuver.grade,
      castTime: maneuver.castTime,
      cooldown: maneuver.cooldown,
      effects: [],
      warrior,
    })));
    expect(character).toEqual(before);
  });

  it("does not give a different rule the effect of a reviewed rank by name alone", () =>
  {
    const custom = { ...zeal, description: "Dodaje +2 do obrażeń kości broni i kości obrażeń." };
    const snapshot = toCombatantSnapshot(fighter("warrior", { maneuvers: [custom] }));

    expect(snapshot.maneuvers[0]).not.toHaveProperty("warrior");
    expect(snapshot.maneuvers[0]).toMatchObject({ description: custom.description, effects: [] });
  });

  it.each([
    { attackerFirst: true, resistant: false, raw: [10, 13, 10, 10, 13] },
    { attackerFirst: false, resistant: false, raw: [13, 10, 10, 13, 10] },
    { attackerFirst: false, resistant: true, raw: [10, 10, 10, 10, 10] },
  ])("requires damage after reduction for Odwet (attacker first $attackerFirst, blocked $resistant)", ({
    attackerFirst, resistant, raw,
  }) =>
  {
    const maneuver = revenge(3);
    const attacker = fighter("warrior", {
      first: attackerFirst, maneuvers: [maneuver], defense: makeDefense("defense", { resistance: resistant ? 10 : 0 }),
    });
    const defender = fighter("target", { first: !attackerFirst, defense: makeDefense("defense", { resistance: 3 }) });
    const { events } = runCombat(toCombatantSnapshot(attacker), toCombatantSnapshot(defender), {
      seed: 7, policyA: scriptedPolicy([maneuver.name]), maxRounds: raw.length,
    });

    expect(events.filter(event => event.kind === "maneuver" || event.kind === "damage")).toMatchObject(
      raw.filter(amount => amount > 10).map(() => ({
        kind: "maneuver", actorId: attacker.id, maneuverId: maneuver.id, castTime: "Standardowa", cooldown: 3,
      })),
    );
    expect(attacks(events, attacker.id)).toMatchObject(raw.map(amount => ({
      raw: amount,
      dealt: amount - 3,
      ...(amount > 10 && { revenge: 3 }),
      defense: { source: 1, resistance: 3 },
    })));
  });

  it("only opens Odwet after damage reaches HP through the barrier", () =>
  {
    const maneuver = revenge(2);
    const attacker = toCombatantSnapshot(fighter("warrior", { maneuvers: [maneuver], barrier: 10 }));
    const defender = toCombatantSnapshot(fighter("target", { first: true }));

    const { events } = runCombat(attacker, defender, {
      seed: 7, policyA: scriptedPolicy([maneuver.name]), maxRounds: 2,
    });

    expect(attacks(events, defender.id)).toMatchObject([
      { dealt: 10, remainingHp: 200, defense: { barrierLoss: 10, remainingBarrier: 0 } },
      { dealt: 10, remainingHp: 190, defense: { barrierLoss: 0, remainingBarrier: 0 } },
    ]);
    const returns = attacks(events, attacker.id);
    expect(returns).toMatchObject([{ raw: 10 }, { raw: 12, revenge: 2 }]);
    expect(returns[0]).not.toHaveProperty("revenge");
  });

  it.each([
    { guardFirst: true, raws: [10, 3, 10] },
    { guardFirst: false, raws: [3, 10, 10] },
  ])("spends Garda's extra parry and charges the next physical strike once (guard first $guardFirst)", ({
    guardFirst, raws,
  }) =>
  {
    const maneuver = guard(2);
    const defender = toCombatantSnapshot(fighter("warrior", {
      first: guardFirst, maneuvers: [maneuver], defense: makeDefense("defense", { parry: 2, resistance: 1 }),
    }));
    const attacker = toCombatantSnapshot(fighter("target", { first: !guardFirst, offense: flatOffense(12) }));
    const { events } = runCombat(defender, attacker, {
      seed: 7, policyA: scriptedPolicy([maneuver.name]), maxRounds: 3,
    });

    expect(events.filter(event => event.kind === "reaction")).toMatchObject([{
      actorId: defender.id, maneuverId: maneuver.id, castTime: "Natychmiastowa", cooldown: 6, guardParry: 7,
    }]);
    expect(attacks(events, attacker.id)).toMatchObject([9, 2, 2].map(parry => ({
      raw: 12, dealt: 11 - parry, defense: { source: 1, resistance: 1, spent: { parry } },
    })));
    const outgoing = attacks(events, defender.id);
    expect(outgoing).toMatchObject(raws.map(raw => ({ raw })));
    expect(outgoing.map(event => event.guardPenalty)).toEqual(guardFirst ? [undefined, 7, undefined] : [7, undefined, undefined]);
  });

  it("adds Zapał alongside Weapon Focus and uses one resistance source", () =>
  {
    const offense = makeOffense("two weapons", 2, 4, 3);
    offense.secondaryWeapon = { ...offense.leadingWeapon, amount: 1, isPhantom: true };
    offense.damageBonus = { amount: 1, grade: 1, bonus: 5, isPhantom: false };
    offense.additionalDamageBonus = { amount: 1, grade: 2, bonus: 7, isPhantom: true };
    const attacker = fighter("warrior", { first: true, offense, maneuvers: [zeal] });
    attacker.perks = [{ ...defaultPerk, id: "weapon-focus", name: "Skupienie na Broni", grade: 2 }];
    const defender = toCombatantSnapshot(fighter("target", {
      defense: makeDefense("defense", { immunity: 1, resistance: 3 }),
    }));
    const options = { seed: 7, policyA: scriptedPolicy([zeal.name]), policyB: basicAttackPolicy, maxRounds: 1 };

    const baseline = runCombat(toCombatantSnapshot({ ...attacker, maneuvers: [], perks: [] }), defender, options);
    const result = runCombat(toCombatantSnapshot(attacker, { focusOffenseId: offense.id }), defender, options);
    const baseAttack = attacks(baseline.events, attacker.id)[0]!;

    expect(result.events.filter(event => event.kind === "maneuver" || event.kind === "damage")).toMatchObject([
      { kind: "maneuver", actorId: attacker.id, maneuverId: zeal.id, castTime: "Standardowa", cooldown: 4 },
    ]);
    expect(attacks(result.events, attacker.id)).toMatchObject([{
      warriorDice: { zeal: { dice: 4, bonus: 4 } },
      weaponFocus: { dice: 3, grade: 2, added: true },
      raw: baseAttack.raw + 6 + 4,
      dealt: baseAttack.dealt + 6 + 4,
      immunityDice: 1,
      defense: { source: 1, resistance: 3 },
    }]);
  });

  it("uses the higher of two results from one die for Echo and applies critical reduction once", () =>
  {
    const offense = makeOffense("sword", 1, 4, 3);
    offense.leadingWeapon.critical.power = 4;
    const attacker = fighter("warrior", { first: true, offense, maneuvers: [echo] });
    const defender = toCombatantSnapshot(fighter("target", {
      offense: makeOffense("sword", 1, 4),
      defense: makeDefense("defense", { resistance: 3 }),
    }), {
      criticalReduction: 2,
    });
    // After initiative, k8 shows 8 and 6 for Echo, then 5 for the defender.
    const options = { seed: 7, policyA: scriptedPolicy([echo.name]), maxRounds: 1 };

    const { events } = runCombat(toCombatantSnapshot(attacker), defender, options);

    expect(events.filter(event => event.kind === "maneuver" || event.kind === "damage")).toMatchObject([
      { kind: "maneuver", actorId: attacker.id, maneuverId: echo.id, castTime: "Standardowa", cooldown: 4 },
    ]);
    expect(attacks(events, attacker.id)).toMatchObject([{
      warriorDice: { echo: { pool: "leadingWeapon", index: 0, grade: 4, faces: [8, 6], kept: 8 } },
      raw: 15,
      dealt: 10,
      critical: true,
      defense: { source: 1, resistance: 3, criticalReduction: 2 },
    }]);
    expect(attacks(events, defender.id)).toMatchObject([{ raw: 5 }]);
  });

  it("rerolls a weapon die on the attacker's turn and checks criticals and doubles on the final faces", () =>
  {
    const offense = makeOffense("sword", 2, 4, 3);
    offense.leadingWeapon.critical.power = 4;
    const maneuver = preciseStrike[1]!;
    const attacker = toCombatantSnapshot(fighter("warrior", { offense, maneuvers: [maneuver] }));
    const defender = toCombatantSnapshot(fighter("target", {
      first: true, offense: flatOffense(1), defense: makeDefense("defense", { resistance: 3 }),
    }), { criticalReduction: 3 });
    // k8 shows 8 and 2, then the reroll shows 8 and the perk's k4 shows 1.
    const options = { seed: 73, policyA: scriptedPolicy([maneuver.name]), maxRounds: 1 };

    const events = runCombat({ ...attacker, followUpStrike: 1 }, defender, options).events;

    expect(events.filter(event => ["maneuver", "reaction", "damage", "attack"].includes(event.kind))).toMatchObject([
      { kind: "attack", actorId: defender.id, raw: 1 },
      { kind: "maneuver", actorId: attacker.id, maneuverId: maneuver.id, castTime: "Nadnatychmiastowa", cooldown: 8 },
      {
        kind: "attack", actorId: attacker.id, raw: 31, dealt: 25, critical: true,
        warriorDice: { preciseStrike: { rank: 2, rerolls: [
          { pool: "leadingWeapon", index: 1, grade: 4, before: 2, after: 8, kept: 8 },
        ] } },
        followUpStrike: { grade: 2, roll: 1 },
        defense: { source: 1, resistance: 3, criticalReduction: 3 },
      },
    ]);
  });

  it("keeps the rerolled damage face from Precise Strike even when lower", () =>
  {
    const offense = makeOffense("sword", 1, 4, 3);
    offense.damageBonus = { amount: 1, grade: 4, bonus: 2, isPhantom: true };
    const maneuver = preciseStrike[0]!;
    const attacker = toCombatantSnapshot(fighter("warrior", { first: true, offense, maneuvers: [maneuver] }));
    const defender = toCombatantSnapshot(fighter("target", { defense: makeDefense("defense", { resistance: 3 }) }));
    // Natural faces are 5 for the weapon and 3 for damage, then 2 for the reroll.
    const options = { seed: 14, policyA: scriptedPolicy([maneuver.name]), maxRounds: 1 };

    const { events } = runCombat(attacker, defender, options);

    expect(attacks(events, attacker.id)).toMatchObject([{
      raw: 12,
      dealt: 9,
      warriorDice: { preciseStrike: { rank: 1, rerolls: [
        { pool: "damageBonus", index: 0, grade: 4, before: 3, after: 2, kept: 2 },
      ] } },
    }]);
  });
});
