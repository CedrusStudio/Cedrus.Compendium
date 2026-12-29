import { describe, expect, it, vi } from "vitest";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { availableProactiveManeuvers, availableReactiveManeuvers } from "../actionEconomy";
import { basicAttackPolicy, scriptedPolicy, valuePolicy, type ActionPolicy } from "../ai/policy";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { resolveDamageReduction } from "../damage";
import { expectedDuelContestGain, resolveDuelContest } from "../duelContests";
import { duelManeuver } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { countScaleSource } from "../scaleSource";
import { trickRanks } from "../trickRules";
import { applyBleedingStrike, beginCunningTurn, finishCunningTurn, queueCunningTurn } from "../warriorTricks";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number, grade = 1, bonus = 0, testBonus = 0) => ({ value, grade, bonus, testBonus });
const firstFace = () => 0;

function trick(name: "cunningTurn" | "bleedingStrike" | "falseFeint" | "deadlyPrecision", grade = 1)
{
  const rank = trickRanks.find(candidate => candidate.rule === name && candidate.grade === grade)!;
  return duelManeuver({ ...rank, id: `${name}-${grade}`, price: 4, tags: [...rank.tags],
    structuredRequirements: [...(rank.structuredRequirements ?? [])], effects: [], hardRequirements: [], cost: { castTime: rank.castTime } });
}

function noRepeat(...ids: string[]): ActionPolicy
{
  return {
    ...basicAttackPolicy,
    chooseAction(self, opponent, available, context)
    {
      for (const id of ids)
      {
        if (self.actions.some(action => typeof action === "object" && action.kind === "maneuver" && action.id === id)) continue;
        const next = available.find(action => action.kind === "maneuver" && action.maneuver.id === id);
        if (next) return next;
      }
      return basicAttackPolicy.chooseAction(self, opponent, available, context);
    },
  };
}

function flat(value: number)
{
  const result = makeOffense("flat", 0, 0);
  result.damageBonus.bonus = value;
  return result;
}

describe("Podstępny Zwrot", () => {
  it.each([1, 2, 3])("queues rank %i only for the next own turn and boosts the test in that turn", rank =>
  {
    const turn = trick("cunningTurn", rank);
    const cut = trick("bleedingStrike");
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(0), maneuvers: [turn, cut],
      attributes: { artifice: stat(10, 2, 2, 3) } });
    const target = makeSnapshot("b", { maxHp: 120, offense: flat(0),
      attributes: { artifice: stat(3, 5), fencing: stat(6) } });
    const events = runCombat(actor, target, {
      seed: 1, maxRounds: 3, policyA: noRepeat(turn.id, cut.id), policyB: basicAttackPolicy,
    }).events;
    expect(events.filter(event => event.kind === "artificeBonus")).toMatchObject([
      { change: "queued", amount: rank + 2, actorId: "a" },
      { change: "active", amount: rank + 2, actorId: "a" },
      { change: "expired", amount: rank + 2, actorId: "a" },
    ]);
    expect(events.filter(event => event.kind === "contestedTest")).toMatchObject([
      { win: true, warriorContest: { kind: "cunningTurn", rank, defenderPool: { skills: ["artifice"], value: 3, grade: 5 },
        attackerPool: { value: 15, grade: 2 } } },
      { win: true, warriorContest: { kind: "bleedingStrike", attackerPool: { value: 17 + rank, grade: 2 } } },
    ]);
    const active = events.findIndex(event => event.kind === "artificeBonus" && event.change === "active");
    const ownSecondTurn = events.findIndex(event => event.kind === "turnStart" && event.actorId === "a" && event.round === 2);
    expect(active).toBe(ownSecondTurn + 1);
  });

  it("awards the bonus after winning the contest on a missed physical shot", () =>
  {
    const turn = trick("cunningTurn");
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, attackKind: "rangedPhysical", maneuvers: [turn],
      attributes: { artifice: stat(20) } });
    const target = makeSnapshot("b", { maxHp: 120, offense: flat(0), reflexValue: 100 });
    const { events } = runCombat(actor, target, { seed: 0, maxRounds: 2, policyA: noRepeat(turn.id) });
    expect(events.filter(event => event.kind === "rangedAttack")[0]).toMatchObject({ hit: false });
    expect(events.find(event => event.kind === "artificeBonus" && event.change === "active")).toMatchObject({ amount: 3 });
    expect(availableProactiveManeuvers(createRuntime({ ...actor, attackKind: "rangedMagic" }), createRuntime(target))).toEqual([]);
  });

  it("expires after a lost turn and contributes to authored effects only while active", () =>
  {
    const turn = trick("cunningTurn");
    const stun = { ...turn, id: "stun", name: "Stun", warrior: undefined,
      effects: [{ type: "control" as const, control: "stun" as const, duration: 1 }] };
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(0), maneuvers: [turn],
      attributes: { artifice: stat(20, 1, 1, 100) } });
    const target = makeSnapshot("b", { offense: flat(0), maneuvers: [stun] });
    const events = runCombat(actor, target, { seed: 1, maxRounds: 3, policyA: noRepeat(turn.id), policyB: noRepeat(stun.id) }).events;
    const lost = events.findIndex(event => event.kind === "pass" && event.actorId === "a" && event.reason === "controlled");
    expect(lost).toBeGreaterThan(0);
    expect(events.slice(lost + 1).find(event => event.kind === "artificeBonus")).toMatchObject({ change: "expired", amount: 3 });

    const self = createRuntime(actor);
    const opponent = createRuntime(target);
    const source = { kind: "selfStat", group: "attributes", key: "artifice" } as const;
    const log = new CombatLogBuilder(0);
    queueCunningTurn(self, 1, log);
    expect(countScaleSource(source, self, opponent)).toBe(21);
    beginCunningTurn(self, log);
    expect(countScaleSource(source, self, opponent)).toBe(24);
    finishCunningTurn(self, log);
    expect(countScaleSource(source, self, opponent)).toBe(21);
  });

  it("treats a tied test as a defense and queues nothing", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attributes: { artifice: stat(8) } }));
    const target = createRuntime(makeSnapshot("b", { attributes: { fencing: stat(8), artifice: stat(1) } }));
    const log = new CombatLogBuilder(0);
    expect(resolveDuelContest(actor, target, "cunningTurn", 1, firstFace, log)).toEqual({ damage: 0 });
    expect(log.build().events).toMatchObject([{ kind: "contestedTest", margin: 0, win: false }]);
    expect(actor.pendingCunningTurn).toBeUndefined();
  });
});

describe("Krwawiący Cios", () => {
  it.each([1, 2, 3])("caps rank %i and ticks from the victim's next turn", rank =>
  {
    const cut = trick("bleedingStrike", rank);
    const snapshot = makeSnapshot("a", { maxHp: 500, offense: flat(11), attackKind: rank === 2 ? "rangedPhysical" : "melee",
      precisionValue: 50, maneuvers: [cut], attributes: { artifice: stat(20) } });
    const actor = rank === 1 ? { ...snapshot, unarmedOffenseId: snapshot.defaultOffenseId } : snapshot;
    const target = makeSnapshot("b", { maxHp: 500, initiativeValue: 30, offense: flat(0), barrier: 2,
      attributes: { fortitude: stat(4) }, defense: makeDefense("d", { resistance: 1 }) });
    const duration = 4 + 2 * rank;
    const { events } = runCombat(actor, target, { seed: 2, maxRounds: 12, policyA: noRepeat(cut.id) });
    const on = events.findIndex(event => event.kind === "statusApplied" && event.bleedingStrike);
    expect(events[on - 1]).toMatchObject({ kind: rank === 2 ? "rangedAttack" : "attack", targetId: "b", remainingHp: 492 });
    expect(events[on]).toMatchObject({ sourceId: "a", targetId: "b", status: "bleeding", duration, stacks: 1,
      bleedingStrike: { rank, hpLoss: 8, addedTurns: duration } });
    const first = events.findIndex(event => event.kind === "statusTick" && event.bleedingStrike);
    expect(events[first - 1]).toMatchObject({ kind: "turnStart", actorId: "b", round: 2 });
    expect(events[first]).toMatchObject({ amount: 1, remainingHp: 491,
      defense: { resistance: 0, barrierLoss: 0, spent: { unique: 0, armor: 0 } } });
    expect(events.filter(event => event.kind === "statusTick" && event.bleedingStrike)).toHaveLength(duration);
    expect(events.filter(event => event.kind === "statusExpired" && event.bleedingStrike)).toHaveLength(1);
  });

  it.each(["barrier", "miss", "failed contest"])("keeps the normal attack without applying bleeding on %s", blocked =>
  {
    const cut = trick("bleedingStrike", 3);
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(5),
      attackKind: blocked === "miss" ? "rangedPhysical" : "melee", maneuvers: [cut], attributes: { artifice: stat(20) } });
    const target = makeSnapshot("b", { maxHp: 120, offense: flat(0),
      barrier: blocked === "barrier" ? 5 : 0, reflexValue: blocked === "miss" ? 100 : 0,
      attributes: { fortitude: stat(blocked === "failed contest" ? 100 : 1) } });
    const { events } = runCombat(actor, target, { seed: 2, maxRounds: 1, policyA: noRepeat(cut.id) });
    expect(events.find(event => event.kind === "contestedTest")).toMatchObject({ win: blocked !== "failed contest" });
    expect(events.find(event => event.kind === (blocked === "miss" ? "rangedAttack" : "attack"))).toMatchObject({
      actorId: "a", remainingHp: blocked === "failed contest" ? 115 : 120,
    });
    expect(events.some(event => event.kind === "statusApplied" || event.kind === "statusTick")).toBe(false);
  });

  it("forecasts damage dice already queued and the defender's reflex against a shot", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attackKind: "rangedPhysical", offense: flat(0), precisionValue: 20,
      attributes: { artifice: stat(20) } }));
    const target = createRuntime(makeSnapshot("b"));
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1)).toBe(0);
    actor.rollMods.push({ type: "roll", modifier: "extraDie", grade: 2 });
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1)).toBe(3);
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1, 5, 50)).toBe(0);
  });

  it("does not value a bleeding strike when every critical is absorbed and the barrier stops both faces", () =>
  {
    const cut = trick("bleedingStrike");
    const offense = makeOffense("blade", 1, 1);
    offense.leadingWeapon.critical = { power: 10, range: 1 };
    const actor = makeSnapshot("a", { offense, initiativeValue: 30, maneuvers: [cut], attributes: { artifice: stat(30) } });
    const target = { ...makeSnapshot("b", { offense: flat(0), barrier: 2 }), criticalReduction: 10 };
    expect(expectedDuelContestGain(createRuntime(actor), createRuntime(target), "bleedingStrike", 1)).toBe(0);
    const valued = runCombat(actor, target, { seed: 1, maxRounds: 1, policyA: valuePolicy }).events;
    expect(valued.some(event => event.kind === "maneuver" && event.maneuverId === cut.id)).toBe(false);
    const scripted = runCombat(actor, target, { seed: 1, maxRounds: 1, policyA: noRepeat(cut.id) }).events;
    expect(scripted.find(event => event.kind === "attack" && event.actorId === "a")).toMatchObject({
      defense: { criticalReduction: 10, barrierLoss: 2 }, remainingHp: target.maxHp,
    });
    expect(scripted.some(event => event.kind === "statusApplied" && event.bleedingStrike)).toBe(false);
  });

  it.each(["melee", "rangedPhysical"] as const)("uses a shared critical cap and applies stagger for %s", attackKind =>
  {
    const offense = makeOffense("two-weapons", 1, 1);
    offense.leadingWeapon.critical = { power: 6, range: 0 };
    offense.secondaryWeapon = { ...offense.leadingWeapon };
    const snapshot = makeSnapshot("a", { offense, attackKind, precisionValue: 30, attributes: { artifice: stat(30) } });
    const actor = createRuntime(snapshot);
    const target = createRuntime({ ...makeSnapshot("b", { barrier: 3 }), criticalReduction: 4 });
    // At least one of the two dice crits on three of four outcomes, lowering mean damage by 3.
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1)).toBe(3);
    actor.statuses.push({ status: "stagger", remaining: 1, stacks: 1 });
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1)).toBe(0);
  });

  it("applies damage multipliers before subtracting the barrier from the bleeding forecast", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { offense: flat(4), attributes: { artifice: stat(30) } }));
    const target = createRuntime(makeSnapshot("b", { barrier: 2 }));
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1)).toBe(2);
    target.activeMultipliers.push({ target: "damageTaken", factor: 0.5, rounding: "nearest", remaining: 1 });
    expect(expectedDuelContestGain(actor, target, "bleedingStrike", 1)).toBe(0);
  });

  it("keeps the longer remaining effect and ticks once through the victim's stun", () =>
  {
    const shorter = trick("bleedingStrike");
    const longer = trick("bleedingStrike", 3);
    const stun = { ...shorter, id: "stun", name: "Stun", warrior: undefined,
      effects: [{ type: "control" as const, control: "stun" as const, duration: 1 }] };
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(2), maneuvers: [shorter, longer, stun],
      attributes: { artifice: stat(20) } });
    const target = makeSnapshot("b", { maxHp: 120, offense: flat(0) });
    const { events } = runCombat(actor, target, { seed: 0, maxRounds: 7, policyA: noRepeat(longer.id, shorter.id, stun.id) });
    expect(events.filter(event => event.kind === "statusApplied")).toMatchObject([
      { duration: 6, stacks: 1, bleedingStrike: { addedTurns: 6 } },
      { duration: 5, stacks: 1, bleedingStrike: { addedTurns: 0 } },
    ]);
    const skipped = events.findIndex(event => event.kind === "pass" && event.actorId === "b" && event.reason === "controlled");
    expect(events[skipped - 1]).toMatchObject({ kind: "statusTick", amount: 1, bleedingStrike: true });
    expect(events.filter(event => event.kind === "statusTick")).toHaveLength(6);
    expect(events.filter(event => event.kind === "statusExpired")).toHaveLength(1);
  });

  it("bypasses a fresh barrier and attributes a lethal tick to bleeding", () =>
  {
    const cut = trick("bleedingStrike", 3);
    const barrier = { ...trick("falseFeint"), id: "barrier", name: "Barrier", warrior: "vampireBarrier" as const };
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(2),
      maneuvers: [cut], attributes: { artifice: stat(20) } });
    const target = makeSnapshot("b", { maxHp: 4, offense: flat(0), maneuvers: [barrier] });
    const { events } = runCombat(actor, target, {
      seed: 1, maxRounds: 2, policyA: noRepeat(cut.id), policyB: scriptedPolicy(["pomiń", barrier.name]),
    });
    const barrierIndex = events.findIndex(event => event.kind === "reaction" && event.vampireBarrier);
    const lethal = events.findIndex(event => event.kind === "statusTick" && event.remainingHp === 0);
    expect(barrierIndex).toBeGreaterThan(0);
    expect(lethal).toBeGreaterThan(barrierIndex);
    expect(events[lethal]).toMatchObject({ status: "bleeding", amount: 1, remainingHp: 0,
      defense: { barrierLoss: 0, remainingBarrier: expect.any(Number) } });
    const lastTick = events[lethal];
    expect(lastTick?.kind === "statusTick" && lastTick.defense?.remainingBarrier).toBeGreaterThan(0);
    expect(events.at(-1)).toMatchObject({ eliminations: [{ targetId: "b", causeEventIndex: lethal }] });
  });

  it("refreshes to a longer duration and keeps an independently authored bleeding visible after expiry", () =>
  {
    const source = createRuntime(makeSnapshot("a"));
    const target = createRuntime(makeSnapshot("b"));
    const log = new CombatLogBuilder(0);
    log.push({ kind: "combatStart", seed: 0, combatants: [{ id: "b", name: "b", maxHp: 40 }] });
    log.push({ kind: "statusApplied", sourceId: "a", targetId: "b", status: "bleeding", duration: 12, stacks: 2 });
    applyBleedingStrike(source, target, 1, 1, log);
    applyBleedingStrike(source, target, 3, 4, log);
    expect(target.statuses).toMatchObject([{ remaining: 8, stacks: 1 }]);
    expect(log.build().events.slice(-2)).toMatchObject([
      { duration: 1, bleedingStrike: { addedTurns: 1 } }, { duration: 8, bleedingStrike: { addedTurns: 7 } },
    ]);
    log.push({ kind: "statusExpired", targetId: "b", status: "bleeding", bleedingStrike: true });
    expect(buildReplayFrames(log.build()).at(-1)?.combatants[0]?.statuses).toEqual(["bleeding"]);
  });
});

describe("Fałszywy Zwód", () => {
  it("keeps the reaction when available reduction cannot offset the defense penalty", () =>
  {
    const feint = trick("falseFeint");
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(5) });
    const defender = makeSnapshot("b", { maxHp: 120, offense: flat(0), maneuvers: [feint],
      defense: makeDefense("d", { bonus: -30 }), attributes: { artifice: stat(30) } });
    const { events } = runCombat(actor, defender, { seed: 1, maxRounds: 2, policyB: valuePolicy });
    expect(events.some(event => event.kind === "reaction" && event.actorId === "b")).toBe(false);
    expect(events.filter(event => event.kind === "attack" && event.actorId === "a")).toMatchObject([{ dealt: 5 }, { dealt: 5 }]);
  });

  it("values the next reducible hit after the current source bypasses reduction", () =>
  {
    const feint = trick("falseFeint");
    const mortal = { ...trick("cunningTurn"), id: "mortal", name: "Mortal", warrior: undefined,
      effects: [{ type: "damage" as const, damage: { amount: 0, grade: 0, bonus: 2 }, damageType: "śmiertelne" as const }] };
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(5), maneuvers: [mortal] });
    const defender = makeSnapshot("b", { maxHp: 120, offense: flat(0), maneuvers: [feint],
      defense: makeDefense("d", { bonus: -3 }), attributes: { artifice: stat(60) } });
    const { events } = runCombat(actor, defender, { seed: 1, maxRounds: 1, policyA: noRepeat(mortal.id), policyB: valuePolicy });
    const reaction = events.findIndex(event => event.kind === "reaction" && event.actorId === "b");
    const damage = events.findIndex(event => event.kind === "damage" && event.targetId === "b");
    expect(reaction).toBeGreaterThan(0);
    expect(reaction).toBeLessThan(damage);
    expect(events[damage]).toMatchObject({ amount: 2, damageType: "śmiertelne" });
    expect(events.find(event => event.kind === "attack" && event.actorId === "a")).toMatchObject({
      dealt: 0, defense: { falseFeint: { used: 5 } },
    });
  });

  it("rolls one k30 on a high margin and consumes only actual incoming reduction", () =>
  {
    const defender = createRuntime(makeSnapshot("b", { attributes: { artifice: stat(40) } }));
    const attacker = createRuntime(makeSnapshot("a", { attributes: { artifice: stat(6), fencing: stat(8) } }));
    const random = vi.fn(firstFace).mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    const log = new CombatLogBuilder(0);
    expect(resolveDuelContest(defender, attacker, "falseFeint", 1, random, log)?.falseFeint).toEqual({ grade: 15, faces: [30], reduction: 30 });
    expect(random).toHaveBeenCalledTimes(3);
    expect(expectedDuelContestGain(defender, attacker, "falseFeint", 1)).toBe(15.5);
    const defense = makeDefense("d", { parry: 2, protection: 1 });
    const spent = defender.defenseSpent;
    expect(resolveDamageReduction(10, defense, "śmiertelne", spent).dealt).toBe(10);
    expect(spent.temporaryUnique).toBe(30);
    expect(resolveDamageReduction(10, defense, "zwyczajne", spent)).toMatchObject({ dealt: 0, reduction: 10 });
    expect(spent).toMatchObject({ parry: 2, armor: 1, unique: 0, temporaryUnique: 23 });
    expect(resolveDamageReduction(25, defense, "bezpośrednie", spent)).toMatchObject({ dealt: 2, reduction: 23 });
    expect(spent.temporaryUnique).toBe(0);
  });

  it("includes a penalty when adding temporary points to the total reduction", () =>
  {
    const { defenseSpent } = createRuntime(makeSnapshot("a"));
    defenseSpent.temporaryUnique = 4;
    expect(resolveDamageReduction(10, makeDefense("d", { bonus: -3 }), "zwyczajne", defenseSpent)).toMatchObject({
      dealt: 9, reduction: 1,
    });
    expect(defenseSpent.temporaryUnique).toBe(3);
  });

  it.each([0, 0.5])("does not roll the extra die or grant capacity at a margin of %s", margin =>
  {
    const defender = createRuntime(makeSnapshot("b", { attributes: { artifice: stat(8 + margin) } }));
    const attacker = createRuntime(makeSnapshot("a", { attributes: { artifice: stat(6), fencing: stat(8) } }));
    const random = vi.fn(firstFace);
    const log = new CombatLogBuilder(0);
    expect(resolveDuelContest(defender, attacker, "falseFeint", 1, random, log)).toEqual({ damage: 0 });
    expect(log.build().events[0]).toMatchObject({ margin, win: margin > 0 });
    expect(random).toHaveBeenCalledTimes(2);
    expect(defender.defenseSpent.temporaryUnique).toBeUndefined();
  });

  it("can react to an unreduced maneuver and spends its pool on the next hit only through round end", () =>
  {
    const feint = trick("falseFeint");
    const unguarded = { ...trick("cunningTurn"), id: "test-hit", name: "Unguarded", warrior: undefined,
      effects: [{ type: "damage" as const, damage: { amount: 0, grade: 0, bonus: 2 }, damageType: "śmiertelne" as const }] };
    const actor = makeSnapshot("a", { maxHp: 120, initiativeValue: 30, offense: flat(2), maneuvers: [unguarded],
      attributes: { artifice: stat(7) } });
    const defender = makeSnapshot("b", { maxHp: 120, offense: flat(0), maneuvers: [feint],
      attributes: { artifice: stat(80) } });
    expect(availableReactiveManeuvers(createRuntime(defender), "śmiertelne")).toHaveLength(1);
    const { events } = runCombat(actor, defender, { seed: 1, maxRounds: 2, policyA: noRepeat(unguarded.id),
      policyB: scriptedPolicy([feint.name, "pomiń"]) });
    const contest = events.find(event => event.kind === "contestedTest");
    const reduction = contest?.warriorContest?.falseFeint?.reduction ?? 0;
    expect(reduction).toBeGreaterThan(2);
    expect(events.find(event => event.kind === "damage")).toMatchObject({ amount: 2, remainingHp: 118 });
    expect(events.filter(event => event.kind === "attack" && event.targetId === "b")).toMatchObject([
      { defense: { falseFeint: { used: 2, remaining: reduction - 2 } }, dealt: 0 }, { dealt: 2 },
    ]);
    const expiry = events.findIndex(event => event.kind === "falseFeintExpired");
    expect(events[expiry]).toMatchObject({ actorId: "b", remaining: reduction - 2 });
    expect(events[expiry + 1]).toMatchObject({ kind: "roundStart", round: 2 });
  });
});

describe("Śmiartelna Precyzja contest", () => {
  it("rolls the first skill die on each side and uses current Fortel excluding test bonus", () =>
  {
    const actor = createRuntime(makeSnapshot("a", { attackKind: "rangedPhysical", attributes: { artifice: stat(8, 2, 2, 6) },
      characteristics: { dexterity: stat(5, 11) } }));
    const defender = createRuntime(makeSnapshot("b", { attributes: { fencing: stat(6, 4), artifice: stat(7) },
      characteristics: { strength: stat(2, 12), dexterity: stat(4, 2) } }));
    const log = new CombatLogBuilder(0);
    queueCunningTurn(actor, 2, log);
    beginCunningTurn(actor, log);
    expect(resolveDuelContest(actor, defender, "deadlyPrecision", 1, () => 0.99, log)).toEqual({ damage: 0, criticalPowerOverride: 14 });
    expect(log.build().events.at(-1)).toMatchObject({ attackerResult: 29, defenderResult: 18, win: true, warriorContest: {
      kind: "deadlyPrecision", criticalPowerOverride: 14,
      attackerPool: { skills: ["artifice", "dexterity"], grade: 2, value: 25 },
      defenderPool: { skills: ["fencing", "dexterity"], grade: 4, value: 10 },
    } });
  });
});
