import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { availableProactiveManeuvers, availableReactiveManeuvers } from "../actionEconomy";
import { scriptedPolicy, valuePolicy } from "../ai/policy";
import { activeBuffProfiles, createRuntime } from "../CombatState";
import { defenseForHit } from "../buffs";
import { resolveAttack } from "../resolveAttack";
import { duelManeuver, maneuverOmission, ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { w10WarriorManeuverReviews, w9WarriorManeuverReviews } from "../warriorManeuvers";
import { declareDefense } from "../warriorRuntime";
import { defensiveMartialRank } from "../unarmed";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function maneuver(rule: string, grade = 1)
{
  const review = [...w9WarriorManeuverReviews, ...w10WarriorManeuverReviews].find(r => r.rule === rule && r.grade === grade)!;
  return duelManeuver(toManeuverDefinition({
    id: rule + grade, name: review.name, description: review.original, grade, castTime: review.castTime, cooldown: review.cooldown,
    tags: ["combat"], price: 1, structuredRequirements: [...review.structuredRequirements],
  }));
}

const stat = (value: number, bonus = 0, testBonus = 0) => ({ grade: 1, value, bonus, testBonus });
const knight = maneuver("knightlyMove");
const steel = maneuver("steelClad");
const boxer = maneuver("boxerGuard");
const shield = maneuver("shieldAttack", 2);
const tail = maneuver("tailTuck", 3);
const cover = maneuver("suddenCover", 2);
const foe = makeSnapshot("foe", { maxHp: 500, offense: makeOffense("sword", 2, 1, 15) });
const fist = { ...foe, unarmedOffenseId: "sword" };
const hit = () => 0;

describe("W10 armament", () =>
{
  const weapon = makeOffense("axe", 2, 2, 2);
  weapon.secondaryWeapon = { ...makeOffense("dagger", 1, 1, 3).leadingWeapon,
    critical: { range: 1, power: 2 }, isPhantom: true };
  const attacker = { ...makeSnapshot("knight", { initiativeValue: 30, offense: weapon, maxHp: 500, maneuvers: [knight] }),
    knightWeapon: "secondaryWeapon" as const, warriorPerks: { weaponFocus: 2, greaterFencing: 0, focusOffenseId: "axe" } };

  it("adds a real die with its own bonus and critical before immunity without mutating either pool", () =>
  {
    const target = makeSnapshot("wall", { defense: makeDefense("d", { immunity: 99 }) });
    const withMove = resolveAttack(attacker, target, hit, { knightWeapon: "secondaryWeapon" });
    expect(withMove).toMatchObject({ raw: 12, weaponFocus: { dice: 2 }, breakdown: { immunityDice: 2 } });
    expect(resolveAttack(attacker, target, hit, { knightWeapon: "leadingWeapon" })).toMatchObject({
      raw: 6, weaponFocus: { dice: 1 }, breakdown: { immunityDice: 3 },
    });
    expect(weapon.secondaryWeapon?.amount).toBe(1);
    expect(weapon.leadingWeapon.amount).toBe(2);
  });

  it("uses the chosen weapon once and keeps profile choice local", () =>
  {
    const log = runCombat(attacker, foe, { seed: 5, maxRounds: 3, policyA: scriptedPolicy([knight.name]) });
    const attacks = log.events.filter(e => e.kind === "attack").filter(e => e.actorId === attacker.id);
    expect(attacks.map(e => e.knightWeapon)).toEqual(["secondaryWeapon", undefined, undefined]);
    expect(buildReplayFrames(log).some(frame => frame.label.includes("Rycerski Ruch · +1 kość (broń dodatkowa)"))).toBe(true);
    for (const invalid of [{ ...attacker, attackKind: "rangedPhysical" as const }, { ...attacker, unarmedOffenseId: "axe" }])
    {
      expect(availableProactiveManeuvers(createRuntime(invalid))).toEqual([]);
      expect(maneuverOmission(knight, invalid)).toBeTruthy();
    }
  });

  it("uses one added die against an unarmed opponent, respecting choice and smaller weapon pool", () =>
  {
    const armed = structuredClone(attacker);
    armed.offenses[0]!.damageBonus = { amount: 1, grade: 3, bonus: 9, isPhantom: false };
    const normal = resolveAttack(armed, foe, hit).raw;
    const a = resolveAttack({ ...armed, unarmedAdvantage: "weapon" }, fist, hit);
    const b = resolveAttack({ ...armed, unarmedAdvantage: "damage" }, fist, hit);
    expect(a).toMatchObject({ raw: normal + 6, advantageDie: "secondaryWeapon" });
    expect(b).toMatchObject({ raw: normal + 1, advantageDie: "damageBonus" });
    expect(resolveAttack({ ...foe, unarmedAdvantage: "damage" }, fist, hit).advantageDie).toBe("leadingWeapon");
    expect(resolveAttack(armed, foe, hit, { defenderStaggered: true })).not.toHaveProperty("advantageDie");
    expect(resolveAttack(armed, foe, hit, { defenderProne: true })).not.toHaveProperty("advantageDie");
    expect(resolveAttack(fist, fist, hit)).not.toHaveProperty("advantageDie");
    expect(resolveAttack(armed, { ...fist, unarmedOffenseId: "stale" }, hit)).not.toHaveProperty("advantageDie");
  });

  it.each([false, true])("charges exactly ten unspent armor with declared heavy armor %s", usesHeavyArmor =>
  {
    const actor = createRuntime({ ...makeSnapshot("plate", { defense: makeDefense("d", { protection: 12, bonus: 10 }), maneuvers: [steel] }), usesHeavyArmor });
    actor.defenseSpent.armor = 3;
    expect(availableReactiveManeuvers(actor, "zwyczajne")).toHaveLength(0);
    actor.defenseSpent.armor = 2;
    expect(availableReactiveManeuvers(actor, "zwyczajne")).toHaveLength(usesHeavyArmor ? 1 : 0);
    if (!usesHeavyArmor) return;
    expect(ruleNotes(actor.snapshot, foe)).toEqual([]);
    const thin = { ...actor.snapshot, defenses: [makeDefense("d", { protection: 9, bonus: 10 })] };
    expect(ruleNotes(thin, foe)).toMatchObject([{ name: steel.name, support: "partial" }]);
    expect(declareDefense(actor, steel)).toEqual({ steelCost: 10 });
    expect(defenseForHit(actor.snapshot, activeBuffProfiles(actor), false)).toMatchObject({ immunity: 1, protection: 2, bonus: 10 });
    expect(actor.defenseSpent.armor).toBe(2);
    expect(availableReactiveManeuvers(actor, "shot")).toHaveLength(0);
  });

  it("trades armor once for the current strike, recovering both pools next round", () =>
  {
    const target = { ...makeSnapshot("plate", { defense: makeDefense("d", { protection: 10 }), maxHp: 500, maneuvers: [steel] }), usesHeavyArmor: true };
    const log = runCombat(foe, target, { seed: 2, policyB: valuePolicy, maxRounds: 3 });
    const hits = log.events.filter(e => e.kind === "attack").filter(e => e.actorId === foe.id);
    expect(hits.map(e => [e.immunityDice, e.reduced])).toEqual([[1, 0], [0, 10], [0, 10]]);
    expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(1);
  });

  it("grants a round-long shield block alongside the attack and adds Sudden Cover in reaction", () =>
  {
    const a = { ...makeSnapshot("shield", { maxHp: 500, initiativeValue: 30, maneuvers: [tail, cover] }), usesShield: true };
    const log = runCombat(a, foe, { seed: 4, maxRounds: 2, policyA: scriptedPolicy([tail.name, cover.name]) });
    const attacks = log.events.filter(e => e.kind === "attack");
    expect(attacks.filter(e => e.actorId === a.id)).toHaveLength(2);
    expect(attacks.filter(e => e.actorId === foe.id).map(e => e.reduced)).toEqual([6, 0]);
    expect(availableProactiveManeuvers(createRuntime({ ...a, usesShield: false }))).toEqual([]);
    expect(availableReactiveManeuvers(createRuntime({ ...a, usesShield: false }))).toEqual([]);
  });
});

describe("W10 unarmed profiles", () =>
{
  const fighter = { ...makeSnapshot("boxer", {
    initiativeValue: 30, maxHp: 500, attributes: { martialArt: stat(4, 2, 99) }, maneuvers: [boxer],
    defense: makeDefense("guard", { parry: 7 }), offense: makeOffense("fists", 2, 1, 3),
  }), unarmedOffenseId: "fists", defensiveMartialRank: 1 };

  it("keeps entered totals and removes only the conditional point vs an armed enemy", () =>
  {
    expect(resolveAttack(fighter, foe, hit)).toMatchObject({ raw: 8 });
    expect(resolveAttack(foe, fighter, hit)).toMatchObject({ martialParry: -1, reduced: 6 });
    expect(resolveAttack(fist, fighter, hit)).toMatchObject({ reduced: 7 });
    const separate = { ...fighter, defensiveMartialMissing: true, addMartialParry: true, addMartialDamage: true };
    expect(resolveAttack(separate, foe, hit)).toMatchObject({ raw: 14, martialDamage: 6 });
    expect(resolveAttack(foe, separate, hit)).toMatchObject({ reduced: 13 });
    expect(resolveAttack(fist, separate, hit)).toMatchObject({ reduced: 14 });
    expect(resolveAttack({ ...separate, addMartialDamage: false }, foe, hit).raw).toBe(8);
    expect(resolveAttack(fist, { ...separate, addMartialParry: false }, hit).reduced).toBe(8);
    expect(fighter.defenses[0]?.parry).toBe(7);
  });

  it("requires the reviewed description and does not stack perk ranks", () =>
  {
    const perk = (grade: number) => ({ name: "Defensywna walka wręcz", grade,
      description: `Dodaje ${grade} redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz.` });
    expect(defensiveMartialRank([perk(1), perk(2), perk(2)])).toBe(2);
    expect(defensiveMartialRank([perk(5), { ...perk(1), description: "Własna reguła" }])).toBe(0);
  });

  it.each([0, -2])("refuses Boxer Guard at %i without clamping ordinary skill damage", value =>
  {
    const actor = structuredClone(fighter);
    actor.skills.attributes.martialArt = stat(1, value - 1, 50);
    expect(ruleNotes(actor, fist)).toMatchObject([{ name: boxer.name, support: "partial" }]);
    expect(availableReactiveManeuvers(createRuntime(actor), "zwyczajne", true)).toEqual([]);
    expect(resolveAttack({ ...actor, addMartialDamage: true }, foe, hit).raw).toBe(8 + value);
  });

  it("limits the reaction to declared unarmed blows and charges the next physical attempt", () =>
  {
    expect(ruleNotes(fighter, foe).some(note => note.name === boxer.name)).toBe(true);
    expect(ruleNotes(fighter, fist).some(note => note.name === boxer.name)).toBe(false);
    const fight = runCombat(fighter, fist, { seed: 3, maxRounds: 3, policyA: valuePolicy });
    expect(fight.events.filter(e => e.kind === "reaction")).toMatchObject([{ boxerParry: 6 }]);
    const attacks = fight.events.filter(e => e.kind === "attack");
    expect(attacks.filter(e => e.actorId === fighter.id).map(e => e.boxerPenalty)).toEqual([undefined, 6, undefined]);
    expect(attacks.filter(e => e.actorId === fist.id).map(e => e.reduced)).toEqual([13, 7, 7]);
    expect(runCombat(fighter, foe, { seed: 3, maxRounds: 3, policyA: valuePolicy }).events.some(e => e.kind === "reaction")).toBe(false);
  });
});

describe("W10 Shield Attack and getting up", () =>
{
  const actor = { ...makeSnapshot("attacker", { maxHp: 500, offense: makeOffense("sword", 1, 1, 20),
    characteristics: { strength: stat(20) }, maneuvers: [shield] }), usesShield: true };
  const wall = makeSnapshot("wall", { maxHp: 500, defense: makeDefense("d", { parry: 5, dodge: 5, block: 5, protection: 100 }) });
  const fight = (fast: boolean) => runCombat(actor, { ...wall, initiative: stat(fast ? 30 : -30) },
    { seed: 1, maxRounds: 3, policyA: scriptedPolicy([shield.name]) });

  it.each([true, false])("resolves one hit, falls even through armor, misses one turn and returns (target first %s)", fast =>
  {
    const log = fight(fast);
    const events = log.events;
    const save = events.findIndex(e => e.kind === "saveTest");
    expect(events[save - 1]).toMatchObject({ kind: "attack", dealt: 0, defense: { source: 1 } });
    expect(events[save]).toMatchObject({ failed: true, balanceFallback: true, shieldAttack: true });
    expect(events.filter(e => e.kind === "pass")).toMatchObject([{ actorId: wall.id, reason: "wstawanie po obaleniu" }]);
    expect(events.filter(e => e.kind === "standUp")).toHaveLength(1);
    const initiatives = events.filter(e => e.kind === "initiative");
    expect(initiatives).toHaveLength(2);
    const standing = initiatives.map(e => e.order.find(o => o.id === actor.id)!.roll);
    expect(standing[1]).toBe(standing[0]);
    const turns = events.filter(e => e.kind === "turnStart");
    expect(turns.filter(e => e.actorId === wall.id).map(e => e.round)).toEqual([1, 2, 3]);
    const blows = events.filter(e => e.kind === "attack");
    expect(blows.filter(e => e.actorId === wall.id)).toHaveLength(2);
    expect(blows.filter(e => e.proneWeapon)).toHaveLength(0);
    expect(buildReplayFrames(log).filter(f => f.event.kind === "standUp")[0]?.round).toBe(fast ? 2 : 1);
    expect(events.some(e => e.kind === "damage")).toBe(false);
  });

  it("does not roll Balance for a defeated target", () =>
  {
    const target = makeSnapshot("fragile", { maxHp: 1, initiativeValue: -30 });
    const { events } = runCombat(actor, target, { seed: 1, maxRounds: 2, policyA: scriptedPolicy([shield.name]) });
    expect(events.find(e => e.kind === "attack")?.remainingHp).toBeLessThanOrEqual(0);
    expect(events.some(e => e.kind === "saveTest" || e.kind === "standUp")).toBe(false);
  });

  it("uses only the balance die and its entered bonus, never dexterity twice", () =>
  {
    const target = { ...wall, balance: { grade: 1, bonus: 99 } };
    const { events } = runCombat(actor, target, { seed: 4, maxRounds: 2, policyA: valuePolicy });
    const check = events.find(e => e.kind === "saveTest")!;
    expect(check.roll).toBeOneOf([100, 101]);
    expect(check.failed).toBe(false);
    expect(events.some(e => e.kind === "standUp")).toBe(false);
  });

  it("allows prone reactions and halves parry and dodge after bonuses while preserving full block", () =>
  {
    const defender = createRuntime({ ...wall, maneuvers: [maneuver("secretGuard")] });
    defender.prone = true;
    const incoming = () => resolveAttack(actor, wall, hit, { defenderProne: true, defenderBuffs: activeBuffProfiles(defender) });
    expect(incoming().proneWeapon).toBe("leadingWeapon");
    expect(availableReactiveManeuvers(defender, "zwyczajne")).toHaveLength(1);
    expect(defenseForHit(wall, [], false, false, true)).toMatchObject({ parry: 2, dodge: 2, block: 5 });
    expect(declareDefense(defender, maneuver("secretGuard"))).toEqual({ secretParry: 2 });
    expect(defenseForHit(wall, activeBuffProfiles(defender), false, false, true)).toMatchObject({ parry: 4, dodge: 2, block: 5 });
  });

  it("requires a declared shield and a melee attack", () =>
  {
    for (const invalid of [{ ...actor, usesShield: undefined }, { ...actor, attackKind: "rangedPhysical" as const }])
    {
      expect(availableProactiveManeuvers(createRuntime(invalid))).toEqual([]);
      expect(maneuverOmission(shield, invalid)).toBeTruthy();
    }
  });
});
