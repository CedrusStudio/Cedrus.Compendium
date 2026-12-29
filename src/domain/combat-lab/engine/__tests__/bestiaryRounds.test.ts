import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { m10Description } from "../../effects/m10Description";
import { bestiaryRanks, type BestiaryRule } from "../bestiaryRules";
import { basicAttackPolicy, scriptedPolicy, valuePolicy, type ActionPolicy } from "../ai/policy";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { createRuntime } from "../CombatState";
import { describeEvent } from "../../replay/describeEvent";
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

function flat(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

const strength = { grade: 3, value: 2, bonus: 1, testBonus: 10 };
const dexterity = { grade: 3, value: 4, bonus: 1, testBonus: 10 };
const spell = { id: "spell", name: "Spell", offense: flat(6), costEssence: 0, castTime: "Natychmiastowa" as const, cooldown: 1 };
const scripted: ActionPolicy = {
  name: "test maneuver",
  chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "maneuver")
    ?? options.find(option => option.kind === "spell") ?? options[0]!,
};
const duel = { seed: 33, maxRounds: 2, maxActionsPerTurn: 2, policyA: scripted, policyB: scripted };

describe("Chwyt:Blokada", () =>
{
  it("uses the chosen effective trait and shares general reduction across spells and shots until the next round", () =>
  {
    const source = {
      ...makeSnapshot("source", { attackKind: "rangedPhysical", offense: flat(6), initiativeValue: 30, precisionValue: 30 }),
      spells: [spell],
    };
    const defender = {
      ...makeSnapshot("defender", { offense: flat(0), characteristics: { strength, dexterity },
        defense: makeDefense("defense", { protection: 1, bonus: 2 }), maneuvers: [reviewed("gloveGuard")] }),
      gloveGuard: "dexterity" as const,
    };
    const events = runCombat(source, defender, duel).events;
    expect(events.filter(event => event.kind === "reaction")).toMatchObject([
      { gloveGuard: { trait: "dexterity", reduction: 5 } },
    ]);
    expect(events.filter(event => event.kind === "spellCast" || event.kind === "rangedAttack")).toMatchObject([
      { kind: "spellCast", dealt: 0, defense: { spent: { armor: 1, unique: 5 } } },
      { kind: "rangedAttack", dealt: 4, defense: { spent: { armor: 0, unique: 2 } } },
      { kind: "spellCast", dealt: 3, defense: { spent: { armor: 1, unique: 2 } } },
      { kind: "rangedAttack", dealt: 6, defense: { spent: { armor: 0, unique: 0 } } },
    ]);
    expect(runCombat(source, { ...defender, gloveGuard: undefined }, duel).events.some(event => event.kind === "reaction")).toBe(false);
  });

  it.each([valuePolicy, tacticalPolicy("balanced")])("saves the glove for a real threat with $name", policyB =>
  {
    const defender = {
      ...makeSnapshot("defender", { offense: flat(0), characteristics: { dexterity }, maneuvers: [reviewed("gloveGuard")] }),
      gloveGuard: "dexterity" as const,
    };
    const source = makeSnapshot("source", { offense: flat(0), initiativeValue: 30, precisionValue: -30 });
    const options = { ...duel, policyB, maxRounds: 1 };
    const harmless = runCombat({ ...source, spells: [spell] }, defender, options);
    expect(harmless.events).toContainEqual(expect.objectContaining({ kind: "spellCast", hit: false }));
    expect(harmless.events).toContainEqual(expect.objectContaining({ kind: "attack", actorId: source.id, raw: 0 }));
    expect(harmless.events.some(event => event.kind === "reaction")).toBe(false);
    const dangerous = { ...source, offenses: [flat(8)] };
    const log = runCombat(dangerous, defender, options);
    const reaction = log.events.find(event => event.kind === "reaction")!;
    expect(describeEvent(reaction, id => id)).toContain("Chwyt:Blokada · Zręczność → +5 redukcji");
    expect(log.events.find(event => event.kind === "attack")).toMatchObject({ raw: 8, dealt: 3 });
    expect(collectAbilityEvidence(log, [dangerous, defender]).find(row => row.id === "gloveGuard")?.observations.map(o => o.kind))
      .toEqual(["reactive", "capacity"]);
  });

  it("can establish the pool on an unavoidable hit without spending it on that hit", () =>
  {
    const unavoidable = toManeuverDefinition({
      id: "unavoidable", name: "Unavoidable", grade: 1, castTime: "Standardowa", cooldown: 0, price: 1, tags: [],
      description: "", effects: [{ type: "damage", damageType: "nieuchronne", damage: { amount: 0, grade: 0, bonus: 6 } }],
    });
    const source = makeSnapshot("source", { offense: flat(6), initiativeValue: 30, maneuvers: [unavoidable] });
    const defender = {
      ...makeSnapshot("defender", { offense: flat(0), characteristics: { strength }, maneuvers: [reviewed("gloveGuard")] }),
      gloveGuard: "strength" as const,
    };
    const events = runCombat(source, defender, { ...duel, maxRounds: 1 }).events;
    expect(events.filter(event => event.kind === "reaction" || event.kind === "damage" ||
      (event.kind === "attack" && event.actorId === source.id))).toMatchObject([
      { kind: "reaction", gloveGuard: { trait: "strength", reduction: 3 } },
      { kind: "damage", amount: 6, defense: { spent: { unique: 0 } } },
      { kind: "attack", dealt: 3, defense: { spent: { unique: 3 } } },
    ]);
  });

  it("adds capacity after prior reduction was already spent in the round", () =>
  {
    const source = {
      ...makeSnapshot("source", { attackKind: "rangedPhysical", offense: flat(6), initiativeValue: 30, precisionValue: 30 }),
      spells: [spell],
    };
    const defender = {
      ...makeSnapshot("defender", { offense: flat(0), characteristics: { strength }, defense: makeDefense("defense", { bonus: 2 }),
        maneuvers: [reviewed("gloveGuard")] }),
      gloveGuard: "strength" as const,
    };
    let reactionAttempts = 0;
    const reserveForShot: ActionPolicy = {
      name: "reserve glove",
      chooseAction: (_self, _opponent, options) => ++reactionAttempts === 1 ? options[0]! : options.find(option => option.kind === "maneuver")!,
    };
    const events = runCombat(source, defender, { ...duel, maxRounds: 1, policyB: reserveForShot }).events;
    expect(events.filter(event => event.kind === "spellCast" || event.kind === "rangedAttack")).toMatchObject([
      { kind: "spellCast", dealt: 4, defense: { spent: { unique: 2 } } },
      { kind: "rangedAttack", dealt: 3, defense: { spent: { unique: 3 } } },
    ]);
  });
});

describe("Zgromadzenie Siły", () =>
{
  it("reads effective Strength and boosts the current physical hit through the end of the third round, excluding spells", () =>
  {
    const attacker = {
      ...makeSnapshot("attacker", { offense: flat(6), characteristics: { strength }, initiativeValue: 30,
        precisionValue: 30, maneuvers: [reviewed("gatherStrength")] }),
      spells: [spell],
    };
    const defender = makeSnapshot("defender", { maxHp: 120, offense: flat(0) });
    const fromRoundTwo: ActionPolicy = {
      name: "delay gather",
      chooseAction: (self, opponent, options) => self.actions.length === 0 && options[0]?.kind === "pass"
        ? options[0] : scripted.chooseAction(self, opponent, options),
    };
    const log = runCombat(attacker, defender, { ...duel, maxRounds: 5, policyA: fromRoundTwo });
    const events = log.events;
    const evidence = collectAbilityEvidence(log, [attacker, defender]).find(row => row.id === "gatherStrength")!;
    expect(evidence.observations.map(o => o.kind)).toEqual(["declared", "active", "effect", "effect", "effect"]);
    for (const effect of evidence.observations.filter(o => o.kind === "effect"))
      expect(effect.relatedEventIndex).toBe(evidence.observations[0]!.eventIndex);
    const strikes = events.filter(event => event.kind === "attack" && event.actorId === attacker.id);
    expect(strikes).toMatchObject([
      { raw: 6 },
      { raw: 7, gatherStrength: { maneuverId: "gatherStrength", rounds: 3, damage: 1 } },
      { raw: 7, gatherStrength: { rounds: 2 } },
      { raw: 7, gatherStrength: { rounds: 1 } },
      { raw: 6 },
    ]);
    expect(strikes[0]).not.toHaveProperty("gatherStrength");
    expect(strikes[4]).not.toHaveProperty("gatherStrength");
    const spells = events.filter(event => event.kind === "spellCast");
    expect(spells).toHaveLength(5);
    for (const event of spells)
    {
      expect(event.raw).toBe(6);
      expect(event).not.toHaveProperty("gatherStrength");
    }
  });

  it("activates on a ranged miss and applies the same bonus to a successful physical shot", () =>
  {
    const attacker = makeSnapshot("shooter", { offense: flat(6), attackKind: "rangedPhysical", precisionValue: 30,
      initiativeValue: 30, characteristics: { strength }, maneuvers: [reviewed("gatherStrength")] });
    const defender = makeSnapshot("defender", { maxHp: 120, offense: flat(0) });
    const shots = (distanceST: number) => runCombat(attacker, defender, { ...duel, distanceST }).events
      .filter(event => event.kind === "rangedAttack");
    expect(shots(5)).toMatchObject([{ hit: true, raw: 7, gatherStrength: { rounds: 3 } }, { hit: true, raw: 7 }]);
    expect(shots(100)).toMatchObject([{ hit: false, raw: 0, gatherStrength: { rounds: 3 } }, { hit: false, raw: 0 }]);
    expect(shots(100)[1]).not.toHaveProperty("gatherStrength");

    // The opening shot misses. The next two hit before the original three-round window expires.
    const archer = makeSnapshot("archer", { attackKind: "rangedPhysical", offense: makeOffense("bow", 1, 3),
      precisionValue: 2, initiativeValue: 30, characteristics: { strength }, maneuvers: [reviewed("gatherStrength")] });
    const opponent = makeSnapshot("opponent", { maxHp: 120, offense: makeOffense("none", 0, 0) });
    const log = runCombat(archer, opponent, { seed: 2, distanceST: 5, maxRounds: 4,
      policyA: scriptedPolicy(["Zgromadzenie Siły"]), policyB: basicAttackPolicy });
    const sequence = log.events.filter(event => event.kind === "rangedAttack");
    expect(sequence.map(event => [event.hit, event.gatherStrength?.rounds])).toEqual([
      [false, 3], [true, 2], [true, 1], [false, undefined],
    ]);
    const observations = collectAbilityEvidence(log, [archer, opponent]).find(row => row.id === "gatherStrength")!.observations;
    // The looping script attempts to redeclare a once-per-fight maneuver in the following rounds.
    expect(observations.filter(o => o.detail === "scripted-unavailable")).toHaveLength(3);
    expect(observations.filter(o => o.detail !== "scripted-unavailable").map(o => o.kind))
      .toEqual(["declared", "active", "failed", "effect", "effect"]);
  });

  it("uses the active bonus in attack decisions, but does not report a benefit for clamped damage", () =>
  {
    const actor = createRuntime(makeSnapshot("actor", { offense: makeOffense("sword", 1, 1, 5) }));
    const defender = makeSnapshot("defender", { offense: flat(0) });
    const target = createRuntime(defender);
    const actions = [{ kind: "attack" as const }, { kind: "spell" as const, spell: { ...spell, offense: flat(7) } }];
    expect(valuePolicy.chooseAction(actor, target, actions).kind).toBe("spell");
    actor.gatherStrength = { maneuverId: "gatherStrength", rounds: 2, damage: 1 };
    expect(valuePolicy.chooseAction(actor, target, actions).kind).toBe("attack");

    const attacker = makeSnapshot("weak", { offense: flat(-2), characteristics: { strength }, maneuvers: [reviewed("gatherStrength")] });
    const log = runCombat(attacker, defender, { ...duel, maxRounds: 1 });
    expect(collectAbilityEvidence(log, [attacker, defender]).find(row => row.id === "gatherStrength")?.observations.map(o => o.kind))
      .toEqual(["declared", "active", "limited"]);
  });

  it.each(["gatherStrength", "chessSwap"] as const)("spends the declaration but does not activate interrupted %s", rule =>
  {
    const attacker = makeSnapshot("attacker", { offense: { ...flat(6), leadingWeapon: makeOffense("sword", 1, 3).leadingWeapon },
      characteristics: { strength }, initiativeValue: 30, maneuvers: [reviewed(rule)] });
    const interrupt = toManeuverDefinition({
      id: "interrupt", name: "Interrupt", grade: 1, castTime: "Natychmiastowa", cooldown: 0, price: 1, tags: [],
      description: "", effects: [{ type: "status", status: "stagger", duration: 1 }],
    });
    const defender = makeSnapshot("defender", { maxHp: 120, offense: flat(0), maneuvers: [interrupt] });
    const events = runCombat(attacker, defender, duel).events;
    expect(events.filter(event => event.kind === "maneuver" && event.actorId === attacker.id)).toHaveLength(1);
    const hits = events.filter(event => event.kind === "attack" && event.actorId === attacker.id);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ raw: 6, staggered: true });
    expect(events.some(event => "gatherStrength" in event || "chessSwap" in event)).toBe(false);
  });
});
