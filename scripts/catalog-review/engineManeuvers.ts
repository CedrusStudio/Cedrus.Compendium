import { canUseCombatAction, type CombatAction, type CombatActionHistory } from "@/domain/characters/combat/CombatActions";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import {
  actionCost, availableProactiveManeuvers, availableReactiveManeuvers, availableRerolls,
} from "@/domain/combat-lab/engine/actionEconomy";
import type { ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import type { AttackKind } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { usesClaws } from "@/domain/combat-lab/engine/graspingClaws";
import { restoredRanks } from "@/domain/combat-lab/engine/restoredManeuvers";
import { duelManeuver, maneuverOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { makeDefense, makeOffense } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { isDuelRulePatch } from "@/domain/data-quality/duelRuleChange";
import { isTimingPatch } from "@/domain/data-quality/timingChange";
import { venomFangCooldown, venomFangName } from "@/domain/data-quality/venomFangChange";
import type { DataChangeRow } from "@/domain/data-quality/dataChangeSet";
import { readCatalogManeuver } from "../catalog-local/maneuvers";
import type { RecordData } from "../catalog-local/drafts";
import { checkManeuverEffect, fixture, probe, type Check } from "./engineEffects";

const preferManeuver: ActionPolicy = {
  name: "prefer the available maneuver",
  chooseAction: (_self, _opponent, options) => options.find(action => action.kind === "maneuver") ?? options[0]!,
};
const fightOptions = { seed: 7, policyA: preferManeuver, policyB: preferManeuver, maxRounds: 2 };
const physicalAttack: CombatAction = { kind: "attack" };
const instant: CombatAction = { kind: "maneuver", id: "another-instant", castTime: "Natychmiastowa" };
const overImmediate: CombatAction = { kind: "maneuver", id: "another-over-immediate", castTime: "Nadnatychmiastowa" };

function singleManeuverRuntime(maneuver: ManeuverDefinition, attackKind: AttackKind = "melee")
{
  return createRuntime(fixture("subject", { attackKind, maneuvers: [maneuver] }));
}

function countOffers(maneuver: ManeuverDefinition, attackKind: AttackKind, funded = true)
{
  const actor = singleManeuverRuntime(maneuver, attackKind);
  actor.resources.essence = funded ? 10 : 9;
  return [
    availableProactiveManeuvers(actor).length,
    availableReactiveManeuvers(actor, "zwyczajne", false, true).length,
    availableReactiveManeuvers(actor, "śmiertelne", false, false).length,
    availableRerolls(actor).length,
  ];
}

function checkExcluded(checks: Check[], maneuver: ManeuverDefinition)
{
  probe(checks, "Excluded maneuver has no executable projection", [maneuver.effects.length, maneuver.warrior ?? null], [0, null]);
  probe(checks, "Coverage explains why the maneuver is omitted", !!maneuverOmission(maneuver), true);
  for (const kind of ["melee", "rangedPhysical", "rangedMagic"] as const)
  {
    probe(checks, "No available declaration or reaction in " + kind, countOffers(maneuver, kind), [0, 0, 0, 0]);
  }
  const actor = fixture("subject", { maneuvers: [maneuver] });
  const opponent = fixture("opponent");
  const baseline = runCombat({ ...actor, maneuvers: [] }, opponent, fightOptions);
  const proposed = runCombat(actor, opponent, fightOptions);
  probe(checks, "Adding the excluded maneuver leaves a seeded duel unchanged",
    proposed.events.length === baseline.events.length &&
    JSON.stringify(proposed.events) === JSON.stringify(baseline.events), true);
}

function checkClaws(checks: Check[], definition: ManeuverDefinition, effects: Effect[])
{
  const ordinary = duelManeuver(definition, false);
  probe(checks, "Without declared claws the rank is omitted", ordinary.simulatable, false);
  checkExcluded(checks, ordinary);
  const projected = duelManeuver(definition, true);
  probe(checks, "Declared claws project only the reviewed profile-dice effect", projected.effects, effects);
  probe(checks, "Declared claw maneuver is offered in melee and omitted at range",
    [countOffers(projected, "melee")[0], countOffers(projected, "rangedPhysical")[0]], [1, 0]);
  const actor = fixture("subject", { maneuvers: [projected], initiativeValue: 30 });
  const opponent = fixture("opponent");
  const enabled = runCombat({ ...actor, clawsOffenseId: actor.defaultOffenseId }, opponent, fightOptions);
  const control = runCombat(actor, opponent, fightOptions);
  const hit = enabled.events.find(event => event.kind === "attack" && event.actorId === actor.id);
  const comparison = control.events.find(event => event.kind === "attack" && event.actorId === actor.id);
  probe(checks, "Only the selected claw profile adds both combatants' damage dice to the hit",
    hit?.kind === "attack" && comparison?.kind === "attack" && [hit.claws, comparison.claws ?? null, hit.raw - comparison.raw],
    [{ own: 2, opponent: 2 }, null, 4]);
}

function checkTiming(checks: Check[], row: DataChangeRow, before: ManeuverDefinition, after: ManeuverDefinition)
{
  probe(checks, "Exact timing change matches the guarded timing rule",
    isTimingPatch(row.collection, row.expectedHash, row.proposed), true);
  const prior = actionCost(singleManeuverRuntime(before), { kind: "maneuver", maneuver: before });
  const corrected = actionCost(singleManeuverRuntime(after), { kind: "maneuver", maneuver: after });
  const legal = (history: CombatActionHistory) => [canUseCombatAction(prior, history), canUseCombatAction(corrected, history)];
  probe(checks, "Both action costs fit the empty round", legal([]), [true, true]);
  if (row.proposed.castTime === "Pełnorundowa")
  {
    probe(checks, "The full-round cost no longer shares a round with a physical attack", legal([physicalAttack]), [true, false]);
    probe(checks, "The full-round cost also blocks a subsequent attack",
      [canUseCombatAction(physicalAttack, [prior]), canUseCombatAction(physicalAttack, [corrected])], [true, false]);
    probe(checks, "Full-round correction stays explicitly manual", after.simulatable, false);
  }
  else
  {
    probe(checks, "The corrected reaction shares a round with a regular immediate maneuver", legal([instant]), [false, true]);
    probe(checks, "The corrected reaction cannot share the over-immediate slot", legal([overImmediate]), [true, false]);
  }
  probe(checks, "Action becomes legal after the round boundary", legal([physicalAttack, instant, overImmediate, "end"]), [true, true]);
  checkExcluded(checks, after);
}

function checkCooldown(checks: Check[], row: DataChangeRow, before: ManeuverDefinition, after: ManeuverDefinition)
{
  if (!Object.hasOwn(row.proposed, "cooldown")) return;
  probe(checks, "Only the reviewed venom ranks change from cooldown zero to four",
    [after.name, [1, 2, 3].includes(after.grade), before.cooldown, after.cooldown, after.simulatable],
    [venomFangName, true, 0, venomFangCooldown, false]);
  const prior = actionCost(singleManeuverRuntime(before), { kind: "maneuver", maneuver: before });
  const corrected = actionCost(singleManeuverRuntime(after), { kind: "maneuver", maneuver: after });
  probe(checks, "The sheet ledger rejects reuse for three rounds and allows it in the fourth completed round",
    Array.from({ length: 5 }, (_, rounds) => {
      const completed = Array.from({ length: rounds }, () => "end" as const);
      return [canUseCombatAction(prior, [prior, ...completed]), canUseCombatAction(corrected, [corrected, ...completed])];
    }),
    [[false, false], [false, false], [false, false], [false, false], [false, true]]);
}

function checkDuelRule(checks: Check[], row: DataChangeRow, definition: ManeuverDefinition, projected: ManeuverDefinition)
{
  const expected = restoredRanks.find(rank => rank.name === definition.name && rank.grade === definition.grade);
  probe(checks, "Exact restored rule matches the reviewed identity and guarded patch",
    [isDuelRulePatch(row.collection, row.expectedHash, row.proposed), projected.warrior, projected.effects],
    [true, expected?.rule, []]);
  const rejected = duelManeuver({ ...definition, cooldown: (definition.cooldown ?? 0) + 1 });
  probe(checks, "Context drift does not enable the dedicated rule", [rejected.simulatable, rejected.warrior ?? null], [false, null]);
  checkExcluded(checks, rejected);
  const wearer = fixture("subject", { maneuvers: [projected], defense: makeDefense("guard", { protection: 1 }) });
  const offense = makeOffense("opponent-offense", 2, 3);
  offense.damageBonus.bonus = 18;
  const opponent = fixture("opponent", { initiativeValue: 30, offense });
  const defensive = runCombat(opponent, { ...wearer, barrier: 5, startingResources: { essence: 10 } }, fightOptions);
  const reactions = defensive.events.filter(event => event.kind === "reaction").filter(event => event.maneuverId === projected.id);
  const incoming = defensive.events.filter(event => event.kind === "attack").filter(event => event.targetId === wearer.id);
  switch (projected.warrior)
  {
    case "wingSpread":
    {
      const events = runCombat({ ...wearer, initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 } }, opponent, fightOptions).events;
      probe(checks, "Wing Spread adds two resistance for one round and lowers initiative by one",
        [events.filter(event => event.kind === "maneuver").map(event => event.wingSpread),
          events.filter(event => event.kind === "attack").filter(event => event.targetId === wearer.id).map(event => event.resistance)],
        [[{ resistance: 2, initiativeDelta: -1, resetsOnStandUp: true }], [2, 0]]);
      break;
    }
    case "vampireBarrier":
      probe(checks, "Vampire Barrier spends temporary points before ordinary barrier and expires by round two",
        [reactions.map(event => event.vampireBarrier),
          incoming.map(event => event.defense?.temporaryBarrier?.spent ?? 0)],
        [[{ gained: 10, remaining: 10 }], [10, 0]]);
      probe(checks, "Vampire Barrier is excluded from a lethal damage reaction", countOffers(projected, "melee"), [0, 1, 0, 0]);
      break;
    case "devilAegis":
      probe(checks, "Aegis spends ten essence for one triggering hit's extra immunity",
        [reactions.map(event => event.devilAegis), incoming.map(event => event.immunityDice)],
        [[{ immunity: 1, costEssence: 10, remainingEssence: 0 }], [1, 0]]);
      probe(checks, "Aegis is unavailable with nine essence", countOffers(projected, "melee", false), [0, 0, 0, 0]);
      break;
    case "snakeMove":
    {
      const weapons = makeOffense("two-weapons", 2, 1);
      weapons.leadingWeapon.critical = { power: 2, range: 2 };
      weapons.secondaryWeapon = { ...weapons.leadingWeapon, isPhantom: true };
      weapons.damageBonus = { amount: 1, grade: 1, bonus: 0, isPhantom: false };
      const attacker = fixture("subject", { maneuvers: [projected], offense: weapons });
      const attacks = (actor: typeof attacker) => runCombat(actor, opponent, fightOptions).events
        .filter(event => event.kind === "attack").filter(event => event.actorId === actor.id);
      const active = attacks(attacker);
      const baseline = attacks({ ...attacker, maneuvers: [] });
      probe(checks, "Snake Move adds one critical damage to each of four weapon dice and leaves the damage die alone",
        active.map((event, index) => event.raw - (baseline[index]?.raw ?? -1)), [4, 0]);
      probe(checks, "Snake Move modifies critical range and power on only the attached physical attack",
        active.map(event => event.snakeMove ?? null), [{ criticalPowerBonus: 1, criticalRangeBonus: 1 }, null]);
      probe(checks, "Snake Move is unavailable in a magic-only profile", countOffers(projected, "rangedMagic"), [0, 0, 0, 0]);
      break;
    }
    default:
      probe(checks, "Dedicated rule has a behavioral fixture", projected.warrior, "supported fixture");
  }
}

export function checkManeuver(
  checks: Check[], row: DataChangeRow, original: RecordData, proposed: RecordData, effects: Effect[],
)
{
  const before = readCatalogManeuver(original);
  const candidate = readCatalogManeuver(proposed);
  probe(checks, "Candidate maneuver projects valid effect and requirement shapes", candidate.valid, true);
  const projected = duelManeuver(candidate.definition);
  if (row.changeKind === "timing") return checkTiming(checks, row, before.definition, projected);
  if (row.changeKind === "duel-rule") return checkDuelRule(checks, row, candidate.definition, projected);
  if (row.proposed.simulatable === false)
  {
    const withClaws = duelManeuver(candidate.definition, true);
    probe(checks, "Both claws declaration paths preserve the explicit exclusion", [
      projected.simulatable, withClaws.simulatable, withClaws.effects, withClaws.warrior ?? null, projected.unsupportedReason,
    ], [false, false, [], null, row.proposed.unsupportedReason]);
    checkExcluded(checks, projected);
    return checkCooldown(checks, row, before.definition, projected);
  }
  if (effects.some(usesClaws)) return checkClaws(checks, candidate.definition, effects);
  probe(checks, "Supported rank projects its authored effects without a dedicated marker", [
    projected.simulatable, projected.effects, projected.warrior ?? null, maneuverOmission(projected) ?? null,
  ], [true, effects, null, null]);
  const expectedPhase = ["Natychmiastowa", "Nadnatychmiastowa"].includes(candidate.definition.castTime) ? [0, 1] : [1, 0];
  probe(checks, "Maneuver is available in its actual action phase", countOffers(projected, "melee").slice(0, 2), expectedPhase);
  if (effects.some(effect => effect.type === "roll"))
    probe(checks, "Melee damage modifier cannot be declared at range", countOffers(projected, "rangedPhysical")[0], 0);
  const actor = fixture("subject", { maneuvers: [projected] });
  const opponent = fixture("opponent", { initiativeValue: 30 });
  const { events } = runCombat(actor, opponent, { ...fightOptions, maxRounds: 1 });
  probe(checks, "The duel can declare the mapped maneuver in its assigned phase",
    events.filter(event => event.kind === "maneuver" || event.kind === "reaction")
      .filter(event => event.maneuverId === projected.id).map(event => event.kind),
    [expectedPhase[0] ? "maneuver" : "reaction"]);
  for (const effect of effects) checkManeuverEffect(checks, effect);
}
