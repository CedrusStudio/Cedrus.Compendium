import { HOLD_REACTION, TACTICAL_POLICY_NAMES } from "@/domain/combat-lab/engine/ai/policyNames";
import type { SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { COMBAT_RULES_VERSION, type SavedPolicy, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";

export const focalId = "focal";
export const opponentId = "opponent";
export const openingId = "opening";
export const policyNames = [...TACTICAL_POLICY_NAMES, "scripted"] as const;
export type PolicyName = typeof policyNames[number];
export const scenarios = ["weak-then-strong", "strong-then-weak", "multiround"] as const;
export type Scenario = typeof scenarios[number];
export const seats = ["A", "B"] as const;
export type Seat = typeof seats[number];
export const initiativeOrders = ["focal-first", "opponent-first"] as const;
export type Initiative = typeof initiativeOrders[number];
export const seedStart = 14001;
export const seedCount = 64;
export const thresholds = { survivalRate: 0.1, decisiveWinRate: 0.1, finalHp: 2 };

function maneuver(id: string, name: string, castTime: ManeuverDefinition["castTime"], effects: Effect[]): ManeuverDefinition
{
  return { id, name, description: "", grade: 1, price: 0, tags: [], hardRequirements: [],
    castTime, cost: { castTime }, cooldown: 1, effects };
}

function damage(amount: number, grade: number, bonus: number): Effect
{
  return { type: "damage", damage: { amount, grade, bonus }, damageType: "zwyczajne" };
}

function weapon(id: string, amount: number, grade: number, bonus: number)
{
  const offense = makeOffense(id, amount, grade);
  return { ...offense, damageBonus: { ...offense.damageBonus, bonus } };
}

function chanceStun(chance: number): Effect
{
  return { type: "chance", chance, then: [{ type: "control", control: "stun", duration: 1 }] };
}

function parry(amount: number): Effect
{
  return { type: "stat", mode: "self", parry: amount, duration: 1, roundEnd: true };
}

const guard = maneuver("guard", "Osłona", "Natychmiastowa", [parry(8)]);
const counter = maneuver("counter", "Kontra", "Natychmiastowa", [chanceStun(45)]);
const advance = maneuver("advance", "Natarcie", "Standardowa", [damage(1, 3, 4)]);
const disruption = maneuver("disruption", "Zakłócenie", "Standardowa", [chanceStun(45)]);
const prepare = maneuver("prepare", "Przygotowanie", "Standardowa", [parry(5)]);
const attackStance: SnapshotMode = {
  name: "Nacisk", baseGrade: 1,
  variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, damage: 3 }] },
};
const guardStance: SnapshotMode = {
  name: "Ochrona", baseGrade: 1,
  variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, parry: 3 }] },
};

export function configurationFor(
  scenario: Scenario, policy: PolicyName, seat: Seat, initiative: Initiative,
): SavedSimulationConfiguration
{
  const multiround = scenario === "multiround";
  const strongOpening = scenario === "strong-then-weak";
  const opening = maneuver(openingId, "Otwarcie", "Standardowa", [
    strongOpening ? damage(2, 3, 12) : damage(1, 2, 1),
    chanceStun(35),
  ]);
  const focal = {
    ...makeSnapshot(focalId, {
      maxHp: multiround ? 40 : 22,
      offense: weapon("focal-weapon", 1, 3, 2),
      defense: makeDefense("focal-armor", { protection: 2 }),
      initiativeValue: initiative === "focal-first" ? 30 : 0,
      maneuvers: multiround ? [guard, counter, advance, disruption, prepare] : [guard, counter],
    }),
    ...(multiround && { stanceOptions: [attackStance, guardStance] }),
  };
  const opponent = makeSnapshot(opponentId, {
    maxHp: 40,
    offense: multiround ? weapon("opponent-weapon", 1, 3, 5)
      : strongOpening ? weapon("opponent-weapon", 1, 2, 1)
      : weapon("opponent-weapon", 2, 3, 12),
    initiativeValue: initiative === "opponent-first" ? 30 : 0,
    maneuvers: [opening],
  });
  const focalPolicy: SavedPolicy = policy === "scripted"
    ? { name: policy, sequence: multiround ? [
      advance.name, guard.name, disruption.name, guard.name, prepare.name, guard.name,
    ] : [HOLD_REACTION, guard.name] }
    : { name: policy };
  const opponentPolicy: SavedPolicy = { name: "scripted", sequence: [opening.name] };
  return {
    rulesVersion: COMBAT_RULES_VERSION,
    count: seedCount,
    seedStart,
    maxRounds: multiround ? 6 : 1,
    a: seat === "A" ? focal : opponent,
    b: seat === "A" ? opponent : focal,
    policyA: seat === "A" ? focalPolicy : opponentPolicy,
    policyB: seat === "A" ? opponentPolicy : focalPolicy,
  };
}
