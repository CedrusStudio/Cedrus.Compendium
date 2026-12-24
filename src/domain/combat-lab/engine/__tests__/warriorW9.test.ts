import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { statEffectToProfile } from "../../effects/statBuff";
import { warriorDetails } from "../../replay/warriorDetails";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { availableProactiveManeuvers, availableReactiveManeuvers, recordAction } from "../actionEconomy";
import { scriptedPolicy, valuePolicy } from "../ai/policy";
import { activeBuffProfiles, createRuntime } from "../CombatState";
import { CombatLogBuilder } from "../CombatLog";
import { hasForcedTest } from "../opponentMemory";
import { expectedPiercingBonus, resolvePiercingStrike } from "../piercingStrike";
import { resolveAttack } from "../resolveAttack";
import { duelManeuver, maneuverOmission, ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { w9WarriorManeuverReviews } from "../warriorManeuvers";
import { declareDefense } from "../warriorRuntime";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function maneuver(rule: typeof w9WarriorManeuverReviews[number]["rule"], grade = 1)
{
  const review = w9WarriorManeuverReviews.find(rank => rank.rule === rule && rank.grade === grade)!;
  return duelManeuver(toManeuverDefinition({
    id: rule + grade, name: review.name, description: review.original, grade, castTime: review.castTime,
    cooldown: review.cooldown, tags: ["combat"], price: 1, structuredRequirements: [...review.structuredRequirements],
  }));
}

function flat(bonus: number)
{
  const offense = makeOffense("sword", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

const stat = (value: number, bonus = 0, testBonus = 0) => ({ grade: 1, value, bonus, testBonus });
const cover = maneuver("suddenCover", 3);
const secret = maneuver("secretGuard");
const pierce = maneuver("piercingStrike", 2);

describe("W9 defensive windows", () =>
{
  const foe = makeSnapshot("foe", { initiativeValue: 30, offense: flat(20), maxHp: 500, precisionValue: 30 });
  const actor = {
    ...makeSnapshot("actor", { maxHp: 500, maneuvers: [cover], reflexValue: 8,
      defense: makeDefense("shield", { block: 4, parry: 1 }), attackKind: "rangedMagic" }),
    usesShield: true,
  };

  it.each([undefined, false, true])("requires a declared shield (%s), preserves the ordinary defense", usesShield =>
  {
    const target = { ...actor, usesShield };
    const log = runCombat(foe, target, { seed: 94, maxRounds: 3, policyB: valuePolicy });
    expect(maneuverOmission(cover, target) === undefined).toBe(usesShield === true);
    expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(usesShield ? 1 : 0);
    expect(log.events.filter(e => e.kind === "attack").map(e => e.dealt)).toEqual([usesShield ? 12 : 15, 15, 15]);
    expect(target.defenses[0]?.block).toBe(4);
  });

  it("raises reflex only for physical shots and never turns block into direct damage reduction", () =>
  {
    for (const kind of ["rangedMagic", "rangedPhysical"] as const)
    {
      const log = runCombat({ ...foe, attackKind: kind }, actor, { seed: 4, policyB: scriptedPolicy([cover.name]), maxRounds: 2 });
      const incoming = log.events.filter(e => e.kind === "rangedAttack" && e.targetId === actor.id);
      expect(log.events.filter(e => e.kind === "reaction")).toMatchObject([{ coverBlock: 3, cooldown: 0 }]);
      expect(incoming[1]).not.toHaveProperty("stWithoutCover");
      if (kind === "rangedMagic") expect(incoming[0]).not.toHaveProperty("stWithoutCover");
      expect(incoming).toMatchObject(kind === "rangedPhysical" ?
        [{ st: 9, dealt: 20 }, { st: 8, dealt: 20 }] :
        [{ st: 8, dealt: 13 }, { st: 8, dealt: 16 }]);
    }
  });

  it("turns an equal shot into a miss without adding one to the distance threshold", () =>
  {
    const shot = { ...foe, attackKind: "rangedPhysical" as const };
    const trial = (precision: number, distanceST: number) => runCombat({
      ...shot, precision: stat(precision),
    }, actor, { seed: 4, policyB: scriptedPolicy([cover.name]), maxRounds: 1, distanceST })
      .events.filter(e => e.kind === "rangedAttack").find(e => e.targetId === actor.id);
    const face = trial(0, 5)!.attackRoll;
    const stopped = trial(9 - face, 5)!;
    expect(stopped).toMatchObject({ attackRoll: 9, stWithoutCover: 8, st: 9, hit: false });
    expect(warriorDetails(stopped)).toContain("ST 8 → 9 · premia zapobiegła trafieniu");
    expect(warriorDetails(trial(8 - face, 5)!)).toContain("ST 8 → 9 · wynik bez zmian");
    expect(warriorDetails(trial(10 - face, 5)!)).toContain("ST 8 → 9 · wynik bez zmian");
    const distant = trial(13 - face, 12)!;
    expect(distant).toMatchObject({ attackRoll: 13, stWithoutCover: 12, st: 12, hit: true });
    expect(warriorDetails(distant)).toContain("dystans utrzymał ST 12");
  });

  it("doubles the current parry of eight and preserves three already spent", () =>
  {
    const defender = createRuntime(makeSnapshot("defender", { defense: makeDefense("d", { parry: 6 }) }));
    const profile = statEffectToProfile({ type: "stat", mode: "self", parry: 2, duration: 1 });
    defender.activeBuffs.push({ profile, remaining: 1 });
    defender.defenseSpent.parry = 3;
    expect(declareDefense(defender, secret)).toEqual({ secretParry: 8 });
    const incoming = () => resolveAttack(foe, defender.snapshot, () => 0, {
      defenseSpent: defender.defenseSpent, defenderBuffs: activeBuffProfiles(defender),
    });
    expect(incoming().reduced).toBe(13);
    expect(incoming().reduced).toBe(0);
    expect(defender.defenseSpent.parry).toBe(16);
  });

  it("keeps shield conditions and shares one immediate slot with Secret Guard", () =>
  {
    const defender = createRuntime({ ...actor, maneuvers: [secret, cover] });
    for (const type of ["shot", "blokowane"] as const)
      expect(availableReactiveManeuvers(defender, type)).toEqual([{ kind: "maneuver", maneuver: secret }, { kind: "maneuver", maneuver: cover }]);
    expect(availableReactiveManeuvers(defender, "bezpośrednie")).toEqual([{ kind: "maneuver", maneuver: secret }]);
    expect(availableReactiveManeuvers(defender, "zwyczajne")).toHaveLength(2);
    recordAction(defender, { kind: "maneuver", maneuver: cover });
    expect(availableReactiveManeuvers(defender, "zwyczajne")).toHaveLength(0);
    defender.actions.push("end");
    expect(availableReactiveManeuvers(defender, "zwyczajne")).toEqual([{ kind: "maneuver", maneuver: secret }]);
    defender.forbiddenTags.push({ tag: "combat", scope: "maneuvers", remaining: 1 });
    expect(availableReactiveManeuvers(defender, "zwyczajne")).toHaveLength(0);
  });
});

describe("W9 contested blow", () =>
{
  const actor = makeSnapshot("attacker", { maxHp: 500, initiativeValue: 30, offense: flat(10),
    attributes: { fencing: stat(8, 1, 2) }, maneuvers: [pierce] });
  const target = { ...makeSnapshot("target", { maxHp: 500, barrier: 2,
    attributes: { fencing: stat(2), artifice: stat(3, 0, 1) },
    defense: makeDefense("d", { parry: 1, resistance: 2 }) }), riposte: 1 };

  it.each([1, 2, 3])("chooses before rolling and attaches the margin to rank %i as one hit", grade =>
  {
    const source = { ...actor, maneuvers: [maneuver("piercingStrike", grade)] };
    const log = runCombat(source, target, { seed: 33, maxRounds: 1, policyA: valuePolicy });
    const check = log.events.find(e => e.kind === "contestedTest")!;
    expect(check.piercing).toMatchObject({ modifier: grade - 1, defense: grade === 1 ? "fencing" : "artifice" });
    expect(check.attackerResult - (grade - 1) - 11).toBeOneOf([1, 2]);
    expect(check.defenderResult - (grade === 1 ? 2 : 4)).toBeOneOf([1, 2]);
    expect(check.opponentPerk?.perk).toBe(grade === 1 ? "riposte" : undefined);
    const bonus = Math.floor(check.margin / 2);
    expect(check.piercing?.damage).toBe(bonus);
    const attack = log.events.filter(e => e.kind === "attack").find(e => e.actorId === source.id)!;
    expect(attack).toMatchObject({
      raw: 10 + bonus, dealt: 7 + bonus, remainingHp: 495 - bonus, piercingBonus: bonus,
      defense: { source: 1, resistance: 2, barrierLoss: 2, spent: { parry: 1 } },
    });
    expect(log.events.some(e => e.kind === "damage")).toBe(false);
    expect(buildReplayFrames(log).some(frame => frame.label.includes(`Przebijające Uderzenie +${bonus} obr.`))).toBe(true);
    expect(hasForcedTest(source, "fencing")).toBe(true);
  });

  it.each([-1, 0, 1, 2, 3])("adds one for each full pair at margin %i and retains the ordinary attack", margin =>
  {
    const attacker = createRuntime(makeSnapshot("a", { attributes: { fencing: stat(3 + margin) } }));
    const defender = createRuntime(makeSnapshot("b", { attributes: { fencing: stat(3) } }));
    const log = new CombatLogBuilder(42);
    const added = resolvePiercingStrike(attacker, defender, 1, () => 0, log);
    expect(added).toBe(margin >= 2 ? 1 : 0);
    expect(log.build().events).toMatchObject([{ kind: "contestedTest", margin, win: margin > 0 }]);
  });

  it("uses the same estimate as exhaustive enumeration and preserves a losing attack", () =>
  {
    // At equal k2 only one of four pairs wins by two with a +1 modifier.
    const tied = makeSnapshot("tied", { attributes: { fencing: stat(3) } });
    expect(expectedPiercingBonus(createRuntime(tied), createRuntime(tied), 2)).toBe(0.25);
    const better = { ...target, skills: { ...target.skills, attributes: { ...target.skills.attributes, fencing: stat(99) } } };
    const fight = runCombat(actor, better, { policyA: scriptedPolicy([pierce.name]), seed: 3, maxRounds: 5 });
    expect(fight.events.filter(e => e.kind === "contestedTest")).toMatchObject([{ win: false }, { win: false }]);
    const hits = fight.events.filter(e => e.kind === "attack").filter(e => e.actorId === actor.id);
    expect(hits.map(hit => hit.raw)).toEqual([10, 10, 10, 10, 10]);
    expect(hits.map(hit => hit.piercingBonus)).toEqual([0, undefined, undefined, undefined, 0]);
  });

  it.each([
    { type: "status", status: "stagger", duration: 1 },
    { type: "forbidTag", tag: "combat", scope: "maneuvers", duration: 1 },
    { type: "forbidAction", action: "maneuvers", duration: 1 },
  ] as const)("respects the recipient of a $type reaction before the pending test", effect =>
  {
    const interrupt = toManeuverDefinition({
      name: "Przerwanie", id: "stop", description: "", grade: 1, price: 1, tags: [],
      castTime: "Natychmiastowa", effects: [effect],
    });
    const fight = runCombat(actor, { ...target, maneuvers: [interrupt] }, {
      seed: 33, maxRounds: 1, policyA: scriptedPolicy([pierce.name]), policyB: scriptedPolicy([interrupt.name]),
    });
    expect(fight.events.some(e => e.kind === "reaction")).toBe(true);
    expect(fight.events.some(e => e.kind === "maneuver")).toBe(true);
    // Stagger targets the attacker. Action and tag bans apply to the wearer of the reaction.
    const interrupted = effect.type === "status";
    expect(fight.events.some(e => e.kind === "contestedTest")).toBe(!interrupted);
    const blow = fight.events.filter(e => e.kind === "attack").find(e => e.actorId === actor.id);
    if (interrupted)
    {
      expect(blow).toMatchObject({ raw: 10, staggered: true });
      expect(blow).not.toHaveProperty("piercingBonus");
    }
    else expect(blow?.piercingBonus).toBeGreaterThan(0);
  });

  it("never applies a melee-only contest to shots or magic and keeps group attacks outside duels", () =>
  {
    for (const attackKind of ["rangedPhysical", "rangedMagic"] as const)
    {
      const shot = { ...actor, attackKind };
      expect(availableProactiveManeuvers(createRuntime(shot))).toEqual([]);
      expect(hasForcedTest(shot, "fencing")).toBe(false);
      expect(maneuverOmission(pierce, shot)).toContain("wręcz");
    }
    const group = { ...actor, maneuvers: [maneuver("sweepingStrike", 3)] };
    expect(ruleNotes(group)).toMatchObject([{ area: "group", support: "manual" }]);
    const options = { seed: 44, policyA: valuePolicy, maxRounds: 3 };
    expect(runCombat(group, target, options)).toEqual(runCombat({ ...group, maneuvers: [] }, target, options));
  });
});
