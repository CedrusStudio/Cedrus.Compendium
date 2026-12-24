import { describe, expect, it } from "vitest";
import type { DamageType, Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { reproduceFight } from "../../persistence/reproduceFight";
import { DUEL_21_RULES_VERSION, DUEL_22_RULES_VERSION } from "../../persistence/SavedSimulation";
import { valuePolicy, type ActionPolicy } from "../ai/policy";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import type { SnapshotSpell } from "../CombatantSnapshot";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const vampireBarrier: ManeuverDefinition = {
  id: "vampire", name: "Bariera Wampiryzmu", warrior: "vampireBarrier", grade: 1,
  description: "Dodaje 10 pwT.", price: 6, tags: ["defensywa", "mord"],
  castTime: "Natychmiastowa", cooldown: 4, cost: { castTime: "Natychmiastowa" }, hardRequirements: [], effects: [],
};
const devilAegis: ManeuverDefinition = {
  id: "devil", name: "Diabelska Egida", warrior: "devilAegis", grade: 1,
  description: "Dodaje 1 niewrażliwości na jeden atak. 10e.", price: 12, tags: ["diabelskie", "defensywa"],
  castTime: "Natychmiastowa", cooldown: 1, cost: { castTime: "Natychmiastowa", essence: 10 }, hardRequirements: [], effects: [],
};

const takeAction: ActionPolicy = {
  name: "first offered action",
  chooseAction: (_self, _opponent, options) => options.find(action => action.kind !== "pass") ?? options[0]!,
};
const preferSpell: ActionPolicy = {
  name: "spell first",
  chooseAction: (_self, _opponent, options) => options.find(action => action.kind === "spell") ?? takeAction.chooseAction(_self, _opponent, options),
};

function fixedOffense(amount: number)
{
  const offense = makeOffense("flat", 0, 3);
  offense.damageBonus.bonus = amount;
  return offense;
}

function fixedDamage(bonus: number, damageType: DamageType): Effect
{
  return { type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType };
}

function otherManeuver(id: string, castTime: ManeuverDefinition["castTime"], effects: Effect[]): ManeuverDefinition
{
  return { id, name: id, grade: 1, description: "", price: 1, tags: [], castTime, cost: { castTime },
    hardRequirements: [], effects };
}

const spell: SnapshotSpell = {
  id: "spell", name: "Test spell", castTime: "Natychmiastowa", cooldown: 1, costEssence: 10, offense: makeOffense("spell", 3, 5),
};

describe("Bariera Wampiryzmu I", () => {
  it("spends temporary points after armor and before ordinary barrier and HP", () => {
    const attacker = makeSnapshot("source", { initiativeValue: 20, offense: fixedOffense(18) });
    const defender = makeSnapshot("target", { barrier: 5, maneuvers: [vampireBarrier], defense: makeDefense("armor", { protection: 1 }) });
    const { events } = runCombat(attacker, defender, { seed: 7, policyB: takeAction, maxRounds: 1 });
    expect(events.find(event => event.kind === "reaction")).toMatchObject({ vampireBarrier: { gained: 10, remaining: 10 } });
    expect(events.find(event => event.kind === "attack" && event.actorId === "source")).toMatchObject({
      dealt: 17, remainingHp: 38,
      defense: { spent: { armor: 1 }, barrierLoss: 15, remainingBarrier: 0, temporaryBarrier: { spent: 10, remaining: 0 } },
    });
  });

  it("protects later sources in the same round and expires before the next round", () => {
    const attacker = makeSnapshot("source", { initiativeValue: 20, offense: fixedOffense(4),
      maneuvers: [otherManeuver("strike", "Standardowa", [fixedDamage(2, "bezpośrednie"), fixedDamage(3, "śmiertelne")])] });
    const defender = makeSnapshot("target", { barrier: 5, maneuvers: [vampireBarrier] });
    const { events } = runCombat(attacker, defender, { seed: 7, policyA: takeAction, policyB: takeAction, maxRounds: 2 });
    expect(events.filter(event => event.kind === "reaction")).toHaveLength(1);
    const damage = events.filter(event => event.kind === "damage").filter(event => event.targetId === "target");
    expect(damage[0]).toMatchObject({ remainingHp: 40, defense: { temporaryBarrier: { spent: 2, remaining: 8 } } });
    expect(damage[1]).toMatchObject({ remainingHp: 37, defense: { barrierLoss: 0, remainingBarrier: 13 } });
    expect(damage[1]?.defense).not.toHaveProperty("temporaryBarrier");
    const attacks = events.filter(event => event.kind === "attack").filter(event => event.actorId === "source");
    expect(attacks).toMatchObject([
      { remainingHp: 37, defense: { barrierLoss: 4, remainingBarrier: 9, temporaryBarrier: { spent: 4, remaining: 4 } } },
      { remainingHp: 37, defense: { barrierLoss: 4, remainingBarrier: 1 } },
    ]);
    expect(attacks[1]?.defense).not.toHaveProperty("temporaryBarrier");
  });

  it("leaves the reaction available for the ordinary attack after a lethal damage effect", () => {
    const attacker = makeSnapshot("source", { initiativeValue: 20, offense: fixedOffense(4),
      maneuvers: [otherManeuver("lethal", "Standardowa", [fixedDamage(3, "śmiertelne")])] });
    const defender = makeSnapshot("target", { maneuvers: [vampireBarrier] });
    const { events } = runCombat(attacker, defender, { seed: 7, policyA: takeAction, policyB: takeAction, maxRounds: 1 });
    expect(events.filter(event => event.kind === "reaction" || (event.kind === "damage" && event.targetId === "target")))
      .toMatchObject([{ kind: "damage", remainingHp: 37 }, { kind: "reaction", vampireBarrier: { gained: 10 } }]);
  });

  it("keeps temporary points after a missed spell for the next attack in the round", () => {
    const attacker = { ...makeSnapshot("source", { initiativeValue: 20, offense: fixedOffense(4) }),
      startingResources: { essence: 10 }, spells: [spell] };
    const defender = makeSnapshot("target", { reflexValue: 100, maneuvers: [vampireBarrier] });
    const { events } = runCombat(attacker, defender, { seed: 7, policyA: preferSpell, policyB: takeAction, maxRounds: 1 });
    expect(events.filter(event => event.kind === "reaction" || (event.kind === "spellCast" && event.actorId === "source") ||
      (event.kind === "attack" && event.actorId === "source"))).toMatchObject([
      { kind: "reaction", vampireBarrier: { gained: 10 } },
      { kind: "spellCast", hit: false },
      { kind: "attack", remainingHp: 40, defense: { temporaryBarrier: { spent: 4, remaining: 6 } } },
    ]);
  });
});

describe("Diabelska Egida I", () => {
  it("spends the spell pool and adds immunity only to the triggering spell", () => {
    const attacker = { ...makeSnapshot("source", { initiativeValue: 20, precisionValue: 20, offense: makeOffense("melee", 3, 5) }),
      startingResources: { essence: 10 }, spells: [spell] };
    const defender = { ...makeSnapshot("target", { maxHp: 100, maneuvers: [devilAegis], defense: makeDefense("defense", { immunity: 1 }) }),
      startingResources: { essence: 10 }, spells: [spell] };
    const { events } = runCombat(attacker, defender, { seed: 7, policyA: preferSpell, policyB: preferSpell, maxRounds: 1 });
    expect(events.find(event => event.kind === "reaction")).toMatchObject({ devilAegis: { immunity: 1, costEssence: 10, remainingEssence: 0 } });
    expect(events.filter(event => event.kind === "spellCast")).toMatchObject([{ actorId: "source", hit: true, immunityRemoved: 2 }]);
    expect(events.find(event => event.kind === "attack" && event.actorId === "source")).toMatchObject({ immunityDice: 1 });
  });

  it.each(["rangedPhysical", "rangedMagic"] as const)("applies one additional immunity to a %s hit", attackKind => {
    const attacker = makeSnapshot("source", { initiativeValue: 20, precisionValue: 20, offense: makeOffense("shot", 2, 5), attackKind });
    const defender = { ...makeSnapshot("target", { maneuvers: [devilAegis] }), startingResources: { essence: 10 } };
    const { events } = runCombat(attacker, defender, { seed: 7, policyB: takeAction, maxRounds: 1 });
    expect(events.find(event => event.kind === "rangedAttack")).toMatchObject({ actorId: "source", hit: true, immunityRemoved: 1 });
  });

  it("charges a missed shot and leaves no essence for another round", () => {
    const attacker = makeSnapshot("source", { initiativeValue: 20, attackKind: "rangedPhysical" });
    const defender = { ...makeSnapshot("target", { reflexValue: 100, maneuvers: [devilAegis] }), startingResources: { essence: 10 } };
    const { events } = runCombat(attacker, defender, { seed: 7, policyB: takeAction, maxRounds: 2 });
    expect(events.filter(event => event.kind === "reaction")).toMatchObject([{ devilAegis: { remainingEssence: 0 } }]);
    expect(events.filter(event => event.kind === "rangedAttack")).toMatchObject([{ hit: false }, { hit: false }]);
  });

  it("keeps the cost and drops the immunity if the triggering spell is interrupted", () => {
    const attacker = { ...makeSnapshot("source", { initiativeValue: 20 }), startingResources: { essence: 10 }, spells: [spell] };
    const drain = otherManeuver("drain", "Nadnatychmiastowa", [{ type: "resource", resource: "essence", delta: -10 }]);
    const defender = { ...makeSnapshot("target", { maneuvers: [devilAegis, drain] }), startingResources: { essence: 10 } };
    const { events } = runCombat(attacker, defender, { seed: 7, policyA: preferSpell, policyB: takeAction, maxRounds: 2 });
    expect(events.filter(event => event.kind === "reaction")).toMatchObject([
      { maneuverId: devilAegis.id, devilAegis: { remainingEssence: 0 } }, { maneuverId: drain.id },
    ]);
    expect(events.some(event => event.kind === "spellCast")).toBe(false);
    expect(events.filter(event => event.kind === "attack" && event.actorId === "source")).toMatchObject([{ immunityDice: 0 }]);
  });

  it("does not consume essence on fixed damage or when the starting pool is absent", () => {
    const attacker = makeSnapshot("source", { initiativeValue: 20,
      maneuvers: [otherManeuver("strike", "Standardowa", [fixedDamage(2, "bezpośrednie")])] });
    const target = makeSnapshot("target", { maneuvers: [devilAegis] });
    const options = { seed: 7, policyA: takeAction, policyB: takeAction, maxRounds: 1 };
    const funded = runCombat(attacker, { ...target, startingResources: { essence: 10 } }, options);
    expect(funded.events.filter(event => event.kind === "reaction" || event.kind === "damage" || (event.kind === "attack" && event.actorId === "source")))
      .toMatchObject([{ kind: "damage" }, { kind: "reaction", devilAegis: { remainingEssence: 0 } }, { immunityDice: 1 }]);
    const unfunded = runCombat(attacker, target, options);
    expect(unfunded.events.some(event => event.kind === "reaction")).toBe(false);
  });

  it.each(["spell", "rangedMagic"] as const)("values a %s hit and saves essence when the same attack cannot hit", kind => {
    const attacker = { ...makeSnapshot("source", {
      initiativeValue: 20, precisionValue: 20, attackKind: "rangedMagic",
      offense: kind === "spell" ? fixedOffense(0) : makeOffense("magic", 3, 5),
    }), startingResources: { essence: 10 }, spells: kind === "spell" ? [spell] : [] };
    const options = { seed: 7, policyA: preferSpell, policyB: tacticalPolicy("tacticalDefense"), maxRounds: 1 };
    function fight(reflexValue: number)
    {
      const defender = { ...makeSnapshot("target", { reflexValue, maneuvers: [devilAegis] }), startingResources: { essence: 10 } };
      return runCombat(attacker, defender, options).events;
    }
    expect(fight(0).find(event => event.kind === "reaction")).toMatchObject({ devilAegis: { remainingEssence: 0 } });
    expect(fight(100).some(event => event.kind === "reaction")).toBe(false);
  });

  it("values the declared spell for Egida and retains the base-offense estimate for legacy fights", () => {
    const attacker = { ...makeSnapshot("source", {
      initiativeValue: 20, precisionValue: 20, attackKind: "rangedMagic", offense: fixedOffense(0),
    }), startingResources: { essence: 10 }, spells: [spell] };
    const defender = { ...makeSnapshot("target", { maxHp: 100, maneuvers: [devilAegis] }), startingResources: { essence: 10 } };
    const options = { seed: 7, policyA: preferSpell, policyB: valuePolicy, maxRounds: 1 };

    const { events } = runCombat(attacker, defender, options);
    expect(events.find(event => event.kind === "reaction")).toMatchObject({
      devilAegis: { immunity: 1, costEssence: 10, remainingEssence: 0 },
    });
    expect(events.find(event => event.kind === "spellCast")).toMatchObject({ hit: true, immunityRemoved: 1 });

    const legacy = runCombat(attacker, defender, { ...options, legacySpellEstimate: true });
    expect(legacy.events.some(event => event.kind === "reaction")).toBe(false);
    expect(legacy.events.find(event => event.kind === "spellCast")).toMatchObject({ hit: true, immunityRemoved: 0 });

    const saved = { a: attacker, b: defender, seedStart: 7, count: 1, maxRounds: 1,
      policyA: { name: "greedyDamage" }, policyB: { name: "value" } };
    const duel22 = reproduceFight({ ...saved, rulesVersion: DUEL_22_RULES_VERSION }, 7);
    expect(duel22.events.find(event => event.kind === "reaction")).toMatchObject({
      devilAegis: { immunity: 1, costEssence: 10, remainingEssence: 0 },
    });
    const duel21 = reproduceFight({ ...saved, rulesVersion: DUEL_21_RULES_VERSION }, 7);
    expect(duel21.events.some(event => event.kind === "reaction")).toBe(false);

    const unreachable = { ...defender, reflex: { ...defender.reflex, value: 100 } };
    const miss = runCombat(attacker, unreachable, options);
    expect(miss.events.some(event => event.kind === "reaction")).toBe(false);
    expect(miss.events.find(event => event.kind === "spellCast")).toMatchObject({ hit: false });
  });

  it("forecasts follow-ups using essence left after the declared spell", () => {
    const followUp: SnapshotSpell = { ...spell, id: "follow-up", castTime: "Nadnatychmiastowa" };
    const attacker = { ...makeSnapshot("source", { initiativeValue: 20, precisionValue: 20, offense: fixedOffense(0) }),
      startingResources: { essence: 10 }, spells: [spell, followUp] };
    const defender = { ...makeSnapshot("target", { maneuvers: [devilAegis] }), startingResources: { essence: 10 } };
    const { events } = runCombat(attacker, defender, { seed: 7, policyA: preferSpell, policyB: tacticalPolicy("tacticalDefense"), maxRounds: 1 });
    expect(events.find(event => event.kind === "decision" && event.phase === "reaction")).toMatchObject({
      declined: false, threat: { source: "spell", possibleFollowUp: 0 },
    });
    expect(events.filter(event => event.kind === "spellCast")).toMatchObject([{ spellId: spell.id, remainingEssence: 0 }]);
  });
});
