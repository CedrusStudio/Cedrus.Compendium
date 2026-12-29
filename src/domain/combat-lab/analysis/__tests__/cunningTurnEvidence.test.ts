import { describe, expect, it } from "vitest";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { CombatLogBuilder, type CombatEvent } from "../../engine/CombatLog";
import { createRuntime } from "../../engine/CombatState";
import { resolveDuelContest } from "../../engine/duelContests";
import { resolveWarriorContest } from "../../engine/warriorContests";
import { beginCunningTurn, finishCunningTurn } from "../../engine/warriorTricks";
import { makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { abilitySeries } from "../abilitySeries";
import { collectAbilityEvidence } from "../abilityEvidence";

const stat = (value: number) => ({ value, grade: 1, bonus: 0, testBonus: 0 });
const firstFace = () => 0;
const turn: ManeuverDefinition = {
  id: "cunning-turn", name: "Podstępny Zwrot", grade: 1, description: "", price: 4, tags: [],
  castTime: "Standardowa", cost: { castTime: "Standardowa" }, cooldown: 4,
  hardRequirements: [], effects: [], warrior: "cunningTurn",
};

function upcomingTurn()
{
  const a = makeSnapshot("a", { maneuvers: [turn], attributes: { artifice: stat(8), fencing: stat(9) } });
  const b = makeSnapshot("b", { attributes: { artifice: stat(7), fencing: stat(8) } });
  const actor = createRuntime(a);
  const opponent = createRuntime(b);
  const log = new CombatLogBuilder(0);

  log.push({ kind: "maneuver", actorId: a.id, targetId: b.id, maneuverId: turn.id, maneuverName: turn.name });
  const triggerRolls = [0.75, 0];
  resolveDuelContest(actor, opponent, "cunningTurn", 1, () => triggerRolls.shift()!, log);
  log.push({ kind: "turnEnd", actorId: a.id, round: 1 });
  log.push({ kind: "turnStart", actorId: a.id, round: 2 });
  beginCunningTurn(actor, log);

  const observations = (fight = log.build()) => collectAbilityEvidence(fight, [a, b]).find(row => row.id === turn.id)!.observations;
  return { actor, opponent, log, observations };
}

describe("Cunning Turn evidence", () =>
{
  it.each([
    { kind: "feint", winningWithoutBonus: true, detail: "artifice-contest" },
    { kind: "trickKick", winningWithoutBonus: false, detail: "artifice-contest-win-changed" },
  ] as const)("credits Artifice on $kind without an attacker pool receipt", ({ kind, winningWithoutBonus, detail }) =>
  {
    const { actor, opponent, log, observations } = upcomingTurn();
    resolveWarriorContest(actor, opponent, kind, 1, firstFace, log);
    finishCunningTurn(actor, log);
    resolveWarriorContest(actor, opponent, kind, 1, firstFace, log);

    const events = log.build().events;
    const tests = events.filter(event => event.kind === "contestedTest" && event.warriorContest?.kind === kind);
    expect(tests).toMatchObject([{ win: true }, { win: winningWithoutBonus }]);
    expect(tests[0]).not.toHaveProperty("warriorContest.attackerPool");
    expect(observations()).toEqual([
      { kind: "declared", detail: "maneuver", eventIndex: 0 },
      { kind: "capacity", detail: "artifice-bonus-queued", eventIndex: 1, relatedEventIndex: 0 },
      { kind: "active", detail: "artifice-bonus-active", eventIndex: 5, relatedEventIndex: 0 },
      { kind: "effect", detail, eventIndex: events.indexOf(tests[0]!), relatedEventIndex: 0 },
    ]);
  });

  it("links to the first decisive result, counting one fight even when more tests were won", () =>
  {
    const { actor, opponent, log } = upcomingTurn();
    resolveWarriorContest(actor, opponent, "feint", 1, firstFace, log);
    resolveWarriorContest(actor, opponent, "trickKick", 1, firstFace, log);
    resolveWarriorContest(actor, opponent, "trickKick", 1, firstFace, log);
    const series = abilitySeries(actor.snapshot, opponent.snapshot);
    series.add(log.build());
    expect(series.rows().find(row => row.id === turn.id)).toMatchObject({
      declarations: 1, capacityDetail: "artifice-bonus-queued", capacityFights: 1, activeFights: 1,
      effectFights: 1, decisiveContestFights: 1,
      sample: { detail: "artifice-contest-win-changed", eventIndex: 7 },
    });
  });

  it("credits a recorded Artifice defense without assuming which pool would be rolled without the bonus", () =>
  {
    const { actor, opponent, log, observations } = upcomingTurn();
    resolveWarriorContest(opponent, actor, "feint", 1, firstFace, log);
    finishCunningTurn(actor, log);
    resolveWarriorContest(opponent, actor, "feint", 1, firstFace, log);

    const events = log.build().events;
    expect(events[6]).toMatchObject({ warriorContest: { defense: "artifice" } });
    expect(events[6]).not.toHaveProperty("warriorContest.defenderPool");
    expect(events[8]).toMatchObject({ warriorContest: { defense: "fencing" } });
    expect(observations().filter(item => item.kind === "effect")).toEqual([
      { kind: "effect", detail: "artifice-contest", eventIndex: 6, relatedEventIndex: 0 },
    ]);
  });

  const baseContest = {
    kind: "contestedTest", sourceId: "b", targetId: "a", attackerResult: 10, defenderResult: 11,
    margin: -1, win: false,
  } as const;

  it.each([
    { kind: "duel", receipt: { warriorContest: {
      kind: "cunningTurn", modifier: 0, defense: "artifice", damage: 0,
      defenderPool: { skills: ["artifice"], value: 10, grade: 1 },
    } } },
    { kind: "melee", receipt: { warriorContest: { kind: "heavyBlow", modifier: -1, defense: "artifice", damage: 0 } } },
    { kind: "piercing", receipt: { piercing: { modifier: 1, defense: "artifice", damage: 0 } } },
    { kind: "bestiary", receipt: { bestiaryContest: {
      kind: "ambush", maneuverId: "ambush", base: 9, modifier: -1, defense: "artifice", damage: 0,
    } } },
  ] satisfies { kind: string; receipt: Partial<Pick<Extract<CombatEvent, { kind: "contestedTest" }>,
    "warriorContest" | "piercing" | "bestiaryContest">> }[])(
    "credits the Artifice defense recorded by the $kind test",
    ({ receipt }) =>
    {
      const { log, observations } = upcomingTurn();
      log.push({ ...baseContest, ...receipt });
      expect(observations().filter(item => item.kind === "effect")).toEqual([
        { kind: "effect", detail: "artifice-contest", eventIndex: 6, relatedEventIndex: 0 },
      ]);
    },
  );

  it("distinguishes a granted reduction from a change to the result of a contest", () =>
  {
    const { log, observations } = upcomingTurn();
    log.push({
      kind: "reaction", actorId: "a", targetId: "b", maneuverId: "cunning-move", maneuverName: "Szczwany Ruch",
      cunningReduction: 11,
    });
    expect(observations().filter(item => item.kind === "effect")).toEqual([
      { kind: "effect", detail: "artifice-cunning-reduction", eventIndex: 6, relatedEventIndex: 0 },
    ]);
  });

  it("counts a Deadly Precision win with an Artifice-based override only once", () =>
  {
    const { actor, opponent, log, observations } = upcomingTurn();
    resolveDuelContest(actor, opponent, "deadlyPrecision", 1, firstFace, log);
    expect(log.build().events[6]).toMatchObject({
      win: true, margin: 3,
      warriorContest: { attackerPool: { skills: ["artifice", "dexterity"] }, criticalPowerOverride: 11 },
    });
    expect(observations().filter(item => item.kind === "effect")).toEqual([
      { kind: "effect", detail: "artifice-contest-win-changed", eventIndex: 6, relatedEventIndex: 0 },
    ]);
  });

  it("credits a tie with an active bonus only as a use and ignores an unchanged test before activation", () =>
  {
    const { log, observations } = upcomingTurn();
    const tie: CombatEvent = {
      kind: "contestedTest", sourceId: "a", targetId: "b", attackerResult: 12, defenderResult: 12, win: false, margin: 0,
      warriorContest: { kind: "feint", modifier: 1, defense: "fencing", damage: 0 },
    };
    log.push(tie);
    const fight = log.build();
    fight.events.splice(3, 0, tie);
    expect(observations(fight).filter(item => item.kind === "effect")).toEqual([
      { kind: "effect", detail: "artifice-contest", eventIndex: 7, relatedEventIndex: 0 },
    ]);
  });

  it("tracks expiration after a lost turn without counting the active bonus as used", () =>
  {
    const { actor, opponent, log, observations } = upcomingTurn();
    log.push({ kind: "pass", actorId: "a", reason: "controlled" });
    finishCunningTurn(actor, log);
    log.push({ kind: "turnEnd", actorId: "a", round: 2 });
    resolveWarriorContest(actor, opponent, "trickKick", 1, firstFace, log);

    expect(observations().slice(2)).toEqual([
      { kind: "active", detail: "artifice-bonus-active", eventIndex: 5, relatedEventIndex: 0 },
      { kind: "limited", detail: "artifice-bonus-expired-unused", eventIndex: 7, relatedEventIndex: 0 },
    ]);
  });

  it("does not infer Artifice from an unlabelled contest or a test of another skill", () =>
  {
    const { log, observations } = upcomingTurn();
    log.push(baseContest);
    log.push({ ...baseContest, warriorContest: { kind: "heavyBlow", modifier: -1, defense: "strength", damage: 0 } });
    expect(observations().some(item => item.kind === "effect")).toBe(false);
  });
});
