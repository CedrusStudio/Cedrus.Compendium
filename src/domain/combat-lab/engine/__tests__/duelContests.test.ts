import { describe, expect, it, vi } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { describeEvent } from "../../replay/describeEvent";
import { availableProactiveManeuvers } from "../actionEconomy";
import { basicAttackPolicy, scriptedPolicy } from "../ai/policy";
import { CombatLogBuilder } from "../CombatLog";
import { toCombatantSnapshot } from "../CombatantSnapshot";
import { createRuntime } from "../CombatState";
import { isDuelContest, isPhysicalTrickContest, type DuelContestKind } from "../duelContestRules";
import { expectedDeflectionWin, expectedDuelContestGain, resolveDeflection, resolveDuelContest } from "../duelContests";
import { duelRanks } from "../duelRules";
import { resolveAttack } from "../resolveAttack";
import { duelManeuver, ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number, grade = 1, bonus = 0, testBonus = 0) => ({ value, grade, bonus, testBonus });
const firstFace = () => 0;

function unarmed(snapshot: ReturnType<typeof makeSnapshot>)
{
  return { ...snapshot, unarmedOffenseId: snapshot.defaultOffenseId };
}

function flatOffense(bonus: number)
{
  const offense = makeOffense("flat", 0, 3);
  offense.damageBonus.bonus = bonus;
  return offense;
}

const ranks = duelRanks.filter(rank => isDuelContest(rank.rule) && !isPhysicalTrickContest(rank.rule));

function recognized(kind: DuelContestKind, grade: number)
{
  const rank = ranks.find(rank => rank.rule === kind && rank.grade === grade)!;
  return duelManeuver(toManeuverDefinition({
    ...rank, tags: [...rank.tags], structuredRequirements: [...(rank.structuredRequirements ?? [])], id: `${kind}-${grade}`, price: 4,
  }));
}

describe("duel-26 melee contests", () => {
  it.each(ranks)("declares and resolves $name $grade in either seat", ({ rule, grade }) =>
  {
    if (!isDuelContest(rule)) throw new Error("Expected a melee contest rank");
    const maneuver = recognized(rule, grade);
    expect(maneuver.warrior).toBe(rule);
    const a = makeSnapshot("a", {
      maxHp: 120, initiativeValue: 20, maneuvers: [maneuver], offense: makeOffense("weapon", 1, 5),
      attributes: { artifice: stat(20), martialArt: stat(20), fencing: stat(20) },
    });
    const b = unarmed(makeSnapshot("b", { maxHp: 120, characteristics: { strength: stat(4) } }));
    for (const swap of [false, true])
    {
      const scripted = scriptedPolicy([maneuver.name]);
      const fight = runCombat(swap ? b : a, swap ? a : b, {
        seed: 104, maxRounds: 1, policyA: swap ? basicAttackPolicy : scripted, policyB: swap ? scripted : basicAttackPolicy,
      });
      const declarations = fight.events.filter(e => e.kind === "maneuver" && e.actorId === "a");
      const contests = fight.events.filter(e => e.kind === "contestedTest" && e.sourceId === "a");
      const attacks = fight.events.filter(e => e.kind === "attack" && e.actorId === "a");
      expect(declarations).toHaveLength(1);
      expect(contests).toMatchObject([{ win: true, warriorContest: { kind: rule } }]);
      expect(attacks).toHaveLength(1);
      expect(describeEvent(contests[0]!, id => id)).toContain(maneuver.name);
      const baseline = { ...a, maneuvers: [] };
      const control = runCombat(swap ? b : baseline, swap ? baseline : b, {
        seed: 104, maxRounds: 1, policyA: basicAttackPolicy, policyB: basicAttackPolicy,
      });
      expect(control.events.some(e => e.kind === "contestedTest" && e.sourceId === "a")).toBe(false);
    }
  });

  it.each([1, 2, 3])("uses one Martial Art die, picks the +2 Strength branch and adds the rank %i margin once", grade =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { martialArt: stat(4, 2, 1, 1), artifice: stat(10, 12, 1, 1) } }));
    const opponent = createRuntime(unarmed(makeSnapshot("b", {
      attributes: { martialArt: stat(4, 3), artifice: stat(3, 10) }, characteristics: { strength: stat(2, 11) },
    })));
    const log = new CombatLogBuilder(1);
    const random = vi.fn(firstFace).mockReturnValueOnce(0.99).mockReturnValueOnce(0.99);
    expect(resolveDuelContest(actor, opponent, "moneyChanger", grade, random, log)).toEqual({ damage: 7 + grade });
    expect(random).toHaveBeenCalledTimes(2);
    expect(log.build().events).toMatchObject([{
      attackerResult: 21 + grade, defenderResult: 14, margin: 7 + grade, win: true,
      warriorContest: {
        kind: "moneyChanger", damage: 7 + grade, modifier: grade - 1, defenderModifier: 2, defense: "strength",
        attackerPool: { skills: ["martialArt", "artifice"], value: 17 + grade, grade: 2 },
        defenderPool: { skills: ["martialArt", "strength"], value: 8, grade: 3 },
      },
    }]);
  });

  it("keeps the first complete defense pool when alternatives tie", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { martialArt: stat(10), artifice: stat(10) } }));
    const opponent = createRuntime(unarmed(makeSnapshot("b", {
      attributes: { martialArt: stat(4), artifice: stat(7) }, characteristics: { strength: stat(5, 6) },
    })));
    const log = new CombatLogBuilder(0);
    expect(resolveDuelContest(actor, opponent, "moneyChanger", 1, firstFace, log)).toEqual({ damage: 9 });
    expect(log.build().events[0]).toMatchObject({
      warriorContest: { defenderPool: { skills: ["martialArt", "artifice"], value: 11, grade: 1 }, defenderModifier: 0 },
    });
  });

  it.each(["rogueAttack", "moneyChanger"] as const)("withholds %s against armed opponents and on ranged profiles", kind =>
  {
    const actor = makeSnapshot("a", { maneuvers: [recognized(kind, 1)] });
    const opponent = makeSnapshot("b");
    expect(availableProactiveManeuvers(createRuntime(actor), createRuntime(opponent))).toEqual([]);
    expect(availableProactiveManeuvers(createRuntime(actor), createRuntime(unarmed(opponent)))).toHaveLength(1);
    expect(ruleNotes(actor, opponent)).toMatchObject([{
      name: actor.maneuvers[0]!.name, support: "manual", reason: "Manewr wymaga przeciwnika walczącego bez broni.",
    }]);
    expect(ruleNotes(actor, unarmed(opponent))).toEqual([]);
    const ranged = createRuntime({ ...actor, attackKind: "rangedPhysical" });
    expect(availableProactiveManeuvers(ranged, createRuntime(unarmed(opponent)))).toEqual([]);
    const random = vi.fn(firstFace);
    const log = new CombatLogBuilder(0);
    expect(resolveDuelContest(createRuntime(actor), createRuntime(opponent), kind, 1, random, log)).toBeUndefined();
    expect(random).not.toHaveBeenCalled();
  });

  it.each([[1, 2], [2, 3], [3, 4]])("grants a phantom die at Rogue Attack rank %i even under immunity", (grade, phantomGrade) =>
  {
    const actor = makeSnapshot("a", {
      initiativeValue: 20, offense: makeOffense("weapon", 1, 6, 8), maneuvers: [recognized("rogueAttack", grade)],
      attributes: { martialArt: stat(20), artifice: stat(20) },
    });
    const target = unarmed(makeSnapshot("b", { defense: makeDefense("d", { immunity: 3 }) }));
    const fight = runCombat(actor, target, {
      seed: 0, maxRounds: 1, policyA: scriptedPolicy([actor.maneuvers[0]!.name]), policyB: basicAttackPolicy,
    });
    expect(fight.events.find(e => e.kind === "contestedTest")).toMatchObject({ warriorContest: { phantomGrade } });
    const hit = fight.events.find(e => e.kind === "attack" && e.actorId === "a");
    expect(hit).toMatchObject({ immunityDice: 2, contestDie: { grade: phantomGrade, isPhantom: true, roll: expect.any(Number) } });
    expect(hit && "raw" in hit && hit.raw).toBeGreaterThanOrEqual(1);
    expect(hit && "raw" in hit && hit.raw).toBeLessThanOrEqual(2 * phantomGrade);
  });

  it("caps the Fencing Duel phantom die at grade 15 and chooses the higher defender pool before rolling", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { fencing: stat(40) } }));
    const target = createRuntime(makeSnapshot("b", { attributes: { fencing: stat(4), artifice: stat(3, 4) } }));
    const log = new CombatLogBuilder(1);
    expect(resolveDuelContest(actor, target, "fencerDuel", 1, firstFace, log)).toEqual({
      damage: 0, die: { amount: 1, grade: 15, bonus: 0, isPhantom: true },
    });
    expect(log.build().events[0]).toMatchObject({ margin: 37, warriorContest: { phantomGrade: 15, defense: "artifice" } });
    expect(expectedDuelContestGain(actor, target, "fencerDuel", 1)).toBe(15.5);
  });

  it.each([[0.5, 0], [1.5, 1]])("uses whole points from a Fencing Duel margin of %s", (margin, grade) =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { fencing: stat(5 + margin) } }));
    const target = createRuntime(makeSnapshot("b", { attributes: { fencing: stat(5) } }));
    const log = new CombatLogBuilder(0);
    const result = resolveDuelContest(actor, target, "fencerDuel", 1, firstFace, log);
    expect(result?.die?.grade).toBe(grade || undefined);
    expect(log.build().events[0]).toMatchObject({ margin, win: true });
  });

  it("adds base Artifice and the target's modified Strength without their test bonuses", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { artifice: stat(12, 1, 4, 30) } }));
    const target = createRuntime(makeSnapshot("b", { characteristics: { strength: stat(8, 1, 4, 20) } }));
    const profile = createDefaultBuffProfile();
    profile.characteristics.strength.value = 2;
    profile.characteristics.strength.bonus = 1;
    profile.characteristics.strength.testBonus = 1;
    target.activeBuffs.push({ profile, remaining: 1 });
    const log = new CombatLogBuilder(1);
    expect(resolveDuelContest(actor, target, "killingArt", 1, firstFace, log)).toEqual({ damage: 12 });
    for (const grade of [1, 2, 3])
      expect(resolveDuelContest(actor, target, "rogueGrip", grade, firstFace, log)).toEqual({ damage: 15 });
    expect(log.build().events.slice(1).map(event => event.kind === "contestedTest" && event.warriorContest?.defenderModifier)).toEqual([3, 2, 1]);
  });

  it("freezes the authored Artifice value before active profiles only when Sztuka Zabijania is present", () =>
  {
    const empty = CreateEmptyCharacter({ name: "Duelist", shortName: "Duelist", tags: [], description: "" });
    const profile = { ...createDefaultBuffProfile(), id: "added-artifice" };
    profile.attributes.artifice.value = 9;
    profile.attributes.artifice.testBonus = 3;
    const card = {
      ...empty, offenses: [flatOffense(20)], buffProfiles: [profile], activeBuffProfileIds: [profile.id],
      attributes: { ...empty.attributes, artifice: stat(12, 1, 4, 30) },
    };
    expect(toCombatantSnapshot(card)).not.toHaveProperty("baseArtifice");
    const snapshot = toCombatantSnapshot(card, { maneuverDefinitions: [recognized("killingArt", 1)] });
    expect(snapshot.baseArtifice).toBe(12);
    expect(snapshot.skills.attributes.artifice).toEqual(stat(21, 1, 4, 33));
    const result = resolveDuelContest(createRuntime(snapshot), createRuntime(makeSnapshot("b")), "killingArt", 1, firstFace, new CombatLogBuilder(0));
    expect(result?.damage).toBe(12);
  });

  it("adds Low Kick's d4−1 to the pending hit on a strict win", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { artifice: stat(7) } }));
    const opponent = createRuntime(makeSnapshot("b", { characteristics: { strength: stat(7) } }));
    const log = new CombatLogBuilder(0);
    const random = vi.fn(firstFace);
    expect(resolveDuelContest(actor, opponent, "lowKick", 1, random, log)).toEqual({ damage: 0 });
    expect(random).toHaveBeenCalledTimes(2);
    expect(log.build().events[0]).toMatchObject({ margin: 0, win: false, warriorContest: { defense: "strength", damage: 0 } });
    random.mockReset().mockReturnValueOnce(0.99).mockReturnValueOnce(0);
    expect(resolveDuelContest(actor, opponent, "lowKick", 1, random, log)).toEqual({
      damage: 0, die: { amount: 1, grade: 2, bonus: -1, isPhantom: false },
    });
    expect(random).toHaveBeenCalledTimes(2);
  });

  it.each([0, 1])("rolls a single Low Kick die after weapon dice, omits its penalty when removed (immunity %i)", immunity =>
  {
    const actor = makeSnapshot("a", { offense: makeOffense("weapon", 1, 5, 5), attributes: { artifice: stat(20) } });
    const defender = makeSnapshot("b", { defense: makeDefense("d", { immunity }) });
    const contest = resolveDuelContest(createRuntime(actor), createRuntime(defender), "lowKick", 1, firstFace, new CombatLogBuilder(0));
    const random = vi.fn(firstFace).mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    const hit = resolveAttack(actor, defender, random, { contestDamageDie: contest?.die, antiZeal: true });
    expect(hit.raw).toBe(immunity ? 6 : 9);
    expect(hit.contestDie).toEqual({ grade: 2, bonus: -1, isPhantom: false, ...(immunity === 0 && { roll: 4 }) });
    expect(hit.antiZeal).toMatchObject({ dice: immunity ? 1 : 2 });
    expect(random).toHaveBeenCalledTimes(immunity ? 1 : 2);
  });

  it.each([false, true])("keeps the Low Kick die of the selected advantage blow (warrior roll path %s)", warriorPath =>
  {
    const actor = makeSnapshot("a", { offense: makeOffense("weapon", 1, 5), attributes: { artifice: stat(20) } });
    const defender = makeSnapshot("b");
    const contest = resolveDuelContest(createRuntime(actor), createRuntime(defender), "lowKick", 1, firstFace, new CombatLogBuilder(0));
    const random = vi.fn(firstFace).mockReturnValueOnce(0).mockReturnValueOnce(0.99).mockReturnValueOnce(0.99).mockReturnValueOnce(0);
    const hit = resolveAttack(actor, defender, random, {
      contestDamageDie: contest?.die, rollMods: [{ type: "roll", modifier: "advantage" }],
      ...(warriorPath && { warriorDice: { preciseStrike: () => undefined } }),
    });
    expect(hit).toMatchObject({ raw: 10, contestDie: { roll: 1, bonus: -1 } });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it.each([true, false])("Guard Break keeps one mitigation and barrier pass, win=%s", win =>
  {
    const maneuver = recognized("guardBreak", 1);
    const actor = makeSnapshot("a", {
      initiativeValue: 20, offense: flatOffense(20), maneuvers: [maneuver], attributes: { martialArt: stat(win ? 30 : 0) },
    });
    const target = makeSnapshot("b", {
      barrier: 30, defense: makeDefense("d", { resistance: 3, parry: 4, dodge: 5, block: 6, protection: 2, bonus: 1 }),
      characteristics: { dexterity: stat(10) },
    });
    const fight = runCombat(actor, target, { seed: 0, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]), policyB: basicAttackPolicy });
    expect(fight.events.filter(e => e.kind === "attack" && e.actorId === "a")).toMatchObject([{
      raw: 20, dealt: win ? 14 : 0, remainingHp: target.maxHp,
      defense: { source: 1, resistance: 3, barrierLoss: win ? 14 : 0, ...(win && { spent: { parry: 0, block: 0, dodge: 0, armor: 2, unique: 1 } }) },
    }]);
    const evidence = collectAbilityEvidence(fight, [actor, target]).find(row => row.id === maneuver.id)?.observations;
    expect(evidence).toContainEqual(expect.objectContaining({ kind: win ? "limited" : "failed", detail: win ? "duel-contest-barrier" : "duel-contest" }));
  });

  it("opens the reaction before resolving the contest and loses the paid addition to stagger", () =>
  {
    const maneuver = recognized("fencerDuel", 1);
    const actor = makeSnapshot("a", { initiativeValue: 20, offense: flatOffense(10), maneuvers: [maneuver], attributes: { fencing: stat(60) } });
    const interrupt = {
      ...toManeuverDefinition({ id: "stagger", name: "Stagger", description: "", grade: 1, castTime: "Natychmiastowa", cooldown: 0, price: 4, tags: [] }),
      effects: [{ type: "status", status: "stagger", duration: 1 }] as const,
    };
    const target = makeSnapshot("b", { maneuvers: [{ ...interrupt, effects: [...interrupt.effects] }] });
    const fight = runCombat(actor, target, { seed: 0, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]), policyB: scriptedPolicy([interrupt.name]) });
    expect(fight.events.filter(e => e.kind === "maneuver" || e.kind === "reaction")).toMatchObject([
      { kind: "maneuver", maneuverId: maneuver.id }, { kind: "reaction", maneuverId: interrupt.id },
    ]);
    expect(fight.events.some(e => e.kind === "contestedTest" && e.sourceId === "a")).toBe(false);
    expect(fight.events.find(e => e.kind === "attack" && e.actorId === "a")).toMatchObject({ raw: 10, staggered: true });
  });

  it("shares strict, pre-roll defense selection with Strike Deflection", () =>
  {
    const reactor = createRuntime(makeSnapshot("reactor", { attributes: { artifice: stat(7) } }));
    const attacker = createRuntime(makeSnapshot("attacker", { attributes: { fencing: stat(7) } }));
    const emit = vi.fn();
    expect(expectedDeflectionWin(reactor, attacker)).toBe(0.25);
    expect(resolveDeflection(reactor, attacker, firstFace, emit)).toBe(false);
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ win: false, margin: 0, warriorContest: expect.objectContaining({ kind: "strikeDeflection", defense: "fencing" }) }));
  });

  it("resolves Strike Deflection before the attacker contest and retains its awarded phantom die", () =>
  {
    const attack = recognized("rogueAttack", 1);
    const rank = duelRanks.find(rank => rank.rule === "strikeDeflection")!;
    const deflection = duelManeuver(toManeuverDefinition({
      ...rank, id: "deflection", price: 4, tags: [...rank.tags], structuredRequirements: [...(rank.structuredRequirements ?? [])],
    }));
    const a = makeSnapshot("a", {
      initiativeValue: 20, maneuvers: [attack], offense: makeOffense("weapon", 1, 5, 5),
      attributes: { martialArt: stat(100), artifice: stat(5) },
    });
    const b = unarmed(makeSnapshot("b", {
      attributes: { artifice: stat(30) }, maneuvers: [deflection], defense: makeDefense("d", { immunity: 1 }),
    }));
    const fight = runCombat(a, b, { seed: 0, maxRounds: 1, policyA: scriptedPolicy([attack.name]), policyB: scriptedPolicy([deflection.name]) });
    expect(fight.events.filter(e => e.kind === "contestedTest")).toMatchObject([
      { sourceId: "b", win: true, warriorContest: { kind: "strikeDeflection" } },
      { sourceId: "a", win: true, warriorContest: { kind: "rogueAttack", phantomGrade: 2 } },
    ]);
    expect(fight.events.find(e => e.kind === "attack" && e.actorId === "a")).toMatchObject({
      deflectedWeapon: "leadingWeapon", immunityDice: 1, contestDie: { isPhantom: true, roll: expect.any(Number) },
    });
  });

  it("reports and consumes the Strength perk on the same incoming hit after a successful defense test", () =>
  {
    const maneuver = recognized("rogueGrip", 1);
    const a = makeSnapshot("a", { initiativeValue: 20, maneuvers: [maneuver], offense: flatOffense(20) });
    const b = { ...makeSnapshot("b", { characteristics: { strength: stat(30) } }), steelResistance: 3 };
    const fight = runCombat(a, b, { seed: 0, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]), policyB: basicAttackPolicy });
    expect(fight.events.find(e => e.kind === "contestedTest")).toMatchObject({
      win: false, opponentPerk: { perk: "steelResistance", rank: 3, timing: "nextAttack" },
    });
    expect(fight.events.find(e => e.kind === "attack" && e.actorId === "a")).toMatchObject({
      raw: 20, dealt: 17, steelResistance: { rank: 3, amount: 3 },
    });
  });
});
