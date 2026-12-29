import { describe, expect, it } from "vitest";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { m10Description } from "../../effects/m10Description";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { getEliminationCauses } from "../../simulation/eliminationCauses";
import { availableProactiveManeuvers, availableReactiveManeuvers } from "../actionEconomy";
import type { ActionPolicy } from "../ai/policy";
import { bestiaryRanks, type BestiaryRule } from "../bestiaryRules";
import { createRuntime } from "../CombatState";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { duelManeuver } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function reviewed(rule: BestiaryRule)
{
  const { name, grade, castTime, cooldown, tags, structuredRequirements } = bestiaryRanks.find(rank => rank.rule === rule)!;
  return duelManeuver(toManeuverDefinition({
    id: rule, name, grade, castTime, cooldown, tags: [...tags], price: 2,
    structuredRequirements: structuredRequirements && [...structuredRequirements],
    description: m10Description(name, grade)!,
  }));
}

function flat(damage: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = damage;
  return offense;
}

const rend = reviewed("rend");
const antiCleave = reviewed("antiCleave");
const devilPunishment = reviewed("devilPunishment");
const impale = reviewed("impale");
const defender = makeSnapshot("defender", { offense: flat(0), maxHp: 120 });
const chooseManeuver: ActionPolicy = {
  name: "test maneuver",
  chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "maneuver") ?? options[0]!,
};
const duel = { seed: 33, maxRounds: 1, policyA: chooseManeuver, policyB: chooseManeuver };

describe("M11 attack maneuvers", () =>
{
  it("uses the full melee hit for Rend and preserves Cleave, before Anti-Cleave and critical reduction", () =>
  {
    const offense = makeOffense("critical", 1, 3, 15);
    offense.leadingWeapon.critical.power = 8;
    const attacker = makeSnapshot("attacker", { offense });
    const defended = { ...defender, criticalReduction: 3, defenses: [makeDefense(defender.defaultDefenseId!, { protection: 2 })] };
    const rollMax = () => 0.99;
    expect(resolveAttack(attacker, defended, rollMax, { cleave: true })).toMatchObject({
      raw: 31, cleaveBonus: 2, dealt: 26,
    });
    expect(resolveAttack(attacker, defended, rollMax, { rend: true, antiCleaveId: antiCleave.id })).toMatchObject({
      raw: 34, rend: { before: 29, bonus: 5 }, antiCleave: { before: 34, reduction: 4 },
      dealt: 25, breakdown: { criticalReduction: 3, reduction: 2 },
    });
    expect(resolveAttack(makeSnapshot("one", { offense: flat(1) }), defender, rollMax, { antiCleaveId: antiCleave.id }))
      .toMatchObject({ raw: 1, dealt: 0, antiCleave: { reduction: 1 } });
  });

  it("uses one reaction on the current hit and records both maneuver effects in replay", () =>
  {
    const attacker = makeSnapshot("attacker", { offense: flat(29), initiativeValue: 30, maneuvers: [rend] });
    const gargoyle = { ...defender, maneuvers: [antiCleave] };
    const log = runCombat(attacker, gargoyle, { ...duel, maxRounds: 2 });
    const attacks = log.events.filter(event => event.kind === "attack" && event.actorId === attacker.id);
    expect(attacks).toMatchObject([
      { raw: 34, dealt: 30, remainingHp: 90, antiCleave: { maneuverId: antiCleave.id, reduction: 4 }, rend: { bonus: 5 } },
      { raw: 29, dealt: 29, remainingHp: 61 },
    ]);
    expect(attacks[1]).not.toHaveProperty("antiCleave");
    const reactions = log.events.filter(event => event.kind === "reaction");
    expect(reactions).toHaveLength(1);
    const frame = buildReplayFrames(log).find(frame => frame.event === attacks[0])!;
    expect(frame.label).toContain("Roztarcie · 20% z 29 → +5 obr.");
    expect(frame.label).toContain("Antyrozpłatanie · 10% z 34 → −4 obr.");
    const evidence = collectAbilityEvidence(log, [attacker, gargoyle]);
    expect(evidence.find(row => row.id === rend.id)?.observations).toContainEqual(expect.objectContaining({ detail: "rend-bonus", kind: "effect" }));
    expect(evidence.find(row => row.id === antiCleave.id)?.observations).toContainEqual(expect.objectContaining({ detail: "anti-cleave-reduction", kind: "effect" }));
  });

  it("reduces direct maneuver damage and protects against shots and spells without reducing lethal or unavoidable damage", () =>
  {
    const direct = (damageType: "bezpośrednie" | "śmiertelne" | "nieuchronne") => toManeuverDefinition({
      id: damageType, name: "Direct damage", grade: 1, price: 1, castTime: "Standardowa", cooldown: 0, tags: [],
      description: "",
      effects: [{ type: "damage", damageType, damage: { amount: 0, grade: 0, bonus: 29 } }],
    });
    const gargoyle = { ...defender, maneuvers: [antiCleave] };
    for (const window of ["shot", "blokowane", "bezpośrednie", "zwyczajne"] as const)
      expect(availableReactiveManeuvers(createRuntime(gargoyle), window)).toHaveLength(1);
    for (const window of ["śmiertelne", "nieuchronne"] as const)
      expect(availableReactiveManeuvers(createRuntime(gargoyle), window)).toHaveLength(0);

    for (const category of ["bezpośrednie", "śmiertelne", "nieuchronne"] as const)
    {
      const source = makeSnapshot("attacker", { offense: flat(0), initiativeValue: 30, maneuvers: [direct(category)] });
      const damage = runCombat(source, gargoyle, duel).events.find(event => event.kind === "damage");
      if (category === "bezpośrednie")
        expect(damage).toMatchObject({ amount: 26, antiCleave: { before: 29, reduction: 3 } });
      else
      {
        expect(damage).toMatchObject({ amount: 29 });
        expect(damage).not.toHaveProperty("antiCleave");
      }
    }

    const shooter = makeSnapshot("shooter", { offense: flat(29), attackKind: "rangedPhysical", precisionValue: 30, initiativeValue: 30 });
    expect(runCombat(shooter, gargoyle, duel).events.find(event => event.kind === "rangedAttack"))
      .toMatchObject({ hit: true, dealt: 26, antiCleave: { before: 29, reduction: 3 } });
    const caster = { ...shooter, spells: [{ id: "spell", name: "Spell", offense: flat(29), costEssence: 0, castTime: "Natychmiastowa" as const }] };
    const castFirst: ActionPolicy = {
      name: "test spell",
      chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "spell") ?? options[0]!,
    };
    const events = runCombat(caster, gargoyle, { ...duel, policyA: castFirst }).events;
    expect(events.find(event => event.kind === "spellCast"))
      .toMatchObject({ hit: true, dealt: 26, antiCleave: { before: 29, reduction: 3 } });
    expect(events.find(event => event.kind === "rangedAttack")).toMatchObject({ hit: true, dealt: 29 });
  });

  it("copies one die from either pool with its spectral flag and without repeating its flat bonus", () =>
  {
    const offense = {
      ...flat(9),
      damageBonus: { amount: 1, grade: 3, bonus: 9, isPhantom: false },
      additionalDamageBonus: { amount: 1, grade: 2, bonus: 1, isPhantom: true },
    };
    const source = makeSnapshot("attacker", { offense, maneuvers: [devilPunishment] });
    const rollMax = () => 0.99;
    expect(resolveAttack(source, defender, rollMax, { devilPunishment: true })).toMatchObject({
      raw: 26, devilPunishment: { pool: "damageBonus", grade: 3, roll: 6, isPhantom: false },
    });
    const immune = { ...defender, defenses: [makeDefense(defender.defaultDefenseId!, { immunity: 2 })] };
    const ordinary = resolveAttack(source, immune, rollMax, { devilPunishment: true });
    expect(ordinary).toMatchObject({ raw: 14, breakdown: { immunityDice: 2 } });
    expect(ordinary.devilPunishment).not.toHaveProperty("roll");
    const ranged = { ...source, attackKind: "rangedPhysical" as const, precision: { ...source.precision, value: 30 },
      devilPool: "additionalDamageBonus" as const };
    expect(resolveRangedAttack(ranged, immune, rollMax, { distanceST: 5, category: "bezpośrednie", devilPunishment: true }))
      .toMatchObject({ raw: 18, devilPunishment: { pool: "additionalDamageBonus", grade: 2, roll: 4, isPhantom: true } });
    expect(offense.damageBonus.amount).toBe(1);
    expect(offense.additionalDamageBonus.amount).toBe(1);
    const weaponOnly = { ...flat(9), leadingWeapon: makeOffense("blade", 1, 3).leadingWeapon };
    expect(availableProactiveManeuvers(createRuntime(makeSnapshot("invalid", { offense: weaponOnly, maneuvers: [devilPunishment] }))))
      .toEqual([]);
  });

  it("reports the added die from the selected blow after advantage and warrior rerolls", () =>
  {
    const offense = { ...flat(9), damageBonus: { amount: 1, grade: 3, bonus: 9, isPhantom: false } };
    const source = makeSnapshot("attacker", { offense });
    const sequence = [0, 0, 0.99, 0.2, 0.99];
    expect(resolveAttack(source, defender, () => sequence.shift()!, {
      devilPunishment: true, rollMods: [{ type: "roll", modifier: "advantage" }], warriorDice: { preciseStrike: 1 },
    })).toMatchObject({ raw: 21, devilPunishment: { roll: 6 }, warriorDice: { preciseStrike: { rank: 1 } } });
    expect(sequence).toEqual([]);
  });

  it("bases Impale on the original loss, spends defenses once, and credits the weapon with elimination", () =>
  {
    const attacker = makeSnapshot("attacker", { offense: flat(10), initiativeValue: 30, maneuvers: [impale] });
    const target = makeSnapshot("target", { maxHp: 4, lethalHealth: 2, lethalRounds: 3, barrier: 3, defense: makeDefense("armor", { protection: 2 }) });
    const log = runCombat(attacker, target, duel);
    const index = log.events.findIndex(event => event.kind === "attack");
    const end = log.events.find(event => event.kind === "combatEnd");
    expect(log.events[index]).toMatchObject({
      dealt: 8, remainingHp: -3, defense: { spent: { armor: 2 }, barrierLoss: 3 },
      impale: { originalHpLoss: 5, extraHpLoss: 2 },
    });
    expect(end?.eliminations).toEqual([{ targetId: target.id, causeEventIndex: index }]);
    expect(getEliminationCauses(log.events, end)).toEqual(["weapon"]);
    expect(buildReplayFrames(log)[index]?.label).toContain("utracone PŻ 5 → dodatkowe −2 PŻ");
  });

  it.each([0, 10])("unlocks Odwet only for actual HP loss, with barrier %i", barrier =>
  {
    const attacker = makeSnapshot("attacker", { offense: flat(10), initiativeValue: 30, maneuvers: [impale] });
    const revenge = { ...impale, id: "revenge", name: "Odwet", warrior: "revenge" as const };
    const target = { ...defender, barrier, maneuvers: [revenge] };
    const events = runCombat(attacker, target, duel).events;
    const first = events.find(event => event.kind === "attack" && event.actorId === attacker.id);
    expect(first).toMatchObject({
      impale: { originalHpLoss: 10 - barrier, extraHpLoss: (10 - barrier) / 2 },
      remainingHp: defender.maxHp - (10 - barrier) * 1.5,
    });
    const retaliation = events.find(event => event.kind === "attack" && event.actorId === target.id);
    if (barrier) expect(retaliation).not.toHaveProperty("revenge");
    else expect(retaliation).toMatchObject({ revenge: 1 });
  });
});
