import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { summarizeFight, type PairedOutcome } from "@/domain/combat-lab/analysis/designer/pairedComparison";
import { exportStudy, replayStudy } from "@/domain/combat-lab/analysis/designer/receipt";
import { runStudy, type DesignerInput, type Study } from "@/domain/combat-lab/analysis/designer/study";
import { selectDefaultDefense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { buildReplayFrames } from "@/domain/combat-lab/replay/buildReplayFrames";
import { pairedScore } from "./pairedScore";
import { loadProfiles } from "./profiles";

const [ledgerRoot, destination, ...extra] = process.argv.slice(2);
assert(ledgerRoot && destination && !extra.length, "Usage: weakPoint.ts <post-M10 ledger> <new local directory>");
const { inputs, profiles } = loadProfiles(ledgerRoot, ["Rycerz: Miecznik"]);
mkdirSync(destination);

function profile(name: string)
{
  const snapshot = profiles.find(row => row.name === name)?.snapshot;
  assert(snapshot && snapshot.defenses.length === 1);
  // Raw post-M10 rows contain back-references and Prisma nulls for optional
  // pools and annotations. Keep engine-significant values, including cooldown.
  const optional = new Set(["secondaryWeapon", "additionalDamageBonus", "simulatable", "unsupportedReason"]);
  return JSON.parse(JSON.stringify(snapshot, (key, value) =>
    key === "characterIds" || (value === null && optional.has(key)) ? undefined : value)) as CombatantSnapshot;
}

function contrast(full: CombatantSnapshot, opponent: CombatantSnapshot, rule: "weakPoint" | "cunningTurn",
  seedStart: number, count: number): DesignerInput
{
  const removed = full.maneuvers.filter(item => item.warrior === rule);
  assert.equal(removed.length, 1);
  if (rule === "weakPoint") assert.equal(removed[0]!.price, 7);
  const label = removed[0]!.name;
  const common = { ...full, sourceCharacterId: full.id };
  return {
    subject: { ...common, name: full.name + " bez „" + label + "”", maneuvers: full.maneuvers.filter(item => item.warrior !== rule) },
    opponent, source: "roster", policyA: "value", policyB: "value", seedStart, count, maxRounds: 20,
    change: { kind: "archetype", replacement: { ...common, name: full.name + " z „" + label + "”", id: full.id + "-full" } },
  };
}

function checkFeint(study: Study)
{
  const actor = study.variant.a;
  const id = actor.maneuvers.find(item => item.warrior === "cunningTurn")!.id;
  const sample = study.evidence.variant.find(row => row.combatantId === actor.id && row.id === id)?.sample;
  assert(sample?.detail === "artifice-contest-win-changed" && sample.seed === 140043);
  const fight = reproduceFight(study.variant, sample.seed);
  const { events } = fight;
  const contest = events[sample.eventIndex];
  const previous = events.slice(0, sample.eventIndex);
  assert.equal(previous.findLast(event => event.kind === "roundStart")?.round, 10);
  const bonus = previous.findLast(event => event.kind === "artificeBonus" && event.actorId === actor.id);
  assert(bonus?.kind === "artificeBonus" && bonus.change === "active" && bonus.amount === 4);
  assert(contest?.kind === "contestedTest" && contest.sourceId === actor.id && contest.warriorContest?.kind === "feint");
  assert(contest.attackerResult === 14 && contest.defenderResult === 10 && contest.warriorContest.damage === 4);
  const hit = events[sample.eventIndex + 1];
  assert(hit?.kind === "attack" && hit.actorId === actor.id && hit.targetId === contest.targetId && hit.raw === 16);
  const before = buildReplayFrames(fight)[sample.eventIndex]!.combatants.find(target => target.id === hit.targetId);
  assert(before && before.hp === hit.remainingHp);
}

function save(input: DesignerInput, file: string, note: string, check?: (study: Study) => void)
{
  const study = runStudy(input);
  const { a: full } = study.variant;
  assert.deepEqual({ ...full, name: study.baseline.a.name, maneuvers: full.maneuvers.filter(item =>
    study.baseline.a.maneuvers.some(other => other.id === item.id)) }, study.baseline.a);
  assert.equal(full.maneuvers.length, study.baseline.a.maneuvers.length + 1);
  const receipt = exportStudy({ study, note });
  const replay = replayStudy(receipt);
  assert.deepEqual(replay.study.evidence, study.evidence);
  check?.(replay.study);
  writeFileSync(join(destination, file + ".json"), receipt, { flag: "wx" });
  return study;
}

// The Designer receipt includes reversed totals only. Replay both seats to
// recover discordant pairs and verify the counts against the imported study.
function measure(study: Study, side: "A" | "B")
{
  const place = (c: SavedSimulationConfiguration) => side === "A" ? c : {
    ...c, a: c.b, b: c.a, policyA: c.policyB, policyB: c.policyA,
  };
  const full = study.variant.a;
  const id = full.maneuvers.find(item => item.warrior === "weakPoint")!.id;
  const before = place(study.baseline);
  const after = place(study.variant);
  const empty = (): Record<PairedOutcome, number> =>
    ({ eliminationWin: 0, eliminationLoss: 0, timeoutWin: 0, timeoutLoss: 0, draw: 0, unresolved: 0 });
  const totals = { baseline: empty(), variant: empty(), fightsDeclared: 0, fightsWithDice: 0, declarations: 0,
    attacksWithDice: 0, dice: 0, rawPips: 0, baselineOpponentHpLost: 0, variantOpponentHpLost: 0 };
  const examples: { gain?: number; loss?: number; noDice?: number } = {};
  const changes = study.comparison.pairs.map(({ seed }) => {
    const baseline = reproduceFight(before, seed);
    const variant = reproduceFight(after, seed);
    const left = summarizeFight(baseline, study.baseline.a, study.baseline.b);
    const right = summarizeFight(variant, full, study.variant.b);
    const a = Number(left.outcome === "eliminationWin");
    const b = Number(right.outcome === "eliminationWin");
    totals.baseline[left.outcome]++;
    totals.variant[right.outcome]++;
    totals.baselineOpponentHpLost += left.hpLost.B;
    totals.variantOpponentHpLost += right.hpLost.B;
    let declarations = 0;
    let attacks = 0;
    for (const event of variant.events)
    {
      if (event.kind === "maneuver" && event.actorId === full.id && event.maneuverId === id) declarations++;
      if ((event.kind !== "attack" && event.kind !== "rangedAttack") || event.actorId !== full.id) continue;
      const dice = event.assassinDice?.weakPoint;
      if (!dice) continue;
      assert(dice.grade === 2 && dice.faces.length > 0 && dice.faces.length === dice.removedDice);
      assert(dice.faces.every(face => Number.isInteger(face) && face >= 1 && face <= 4));
      attacks++;
      totals.dice += dice.faces.length;
      totals.rawPips += dice.faces.reduce((sum, face) => sum + face, 0);
    }
    assert(attacks <= declarations);
    totals.fightsDeclared += Number(declarations > 0);
    totals.fightsWithDice += Number(attacks > 0);
    totals.declarations += declarations;
    totals.attacksWithDice += attacks;
    if (attacks && b > a) examples.gain ??= seed;
    if (attacks && b < a) examples.loss ??= seed;
    if (declarations && !attacks) examples.noDice ??= seed;
    return b - a;
  });
  if (side === "A")
  {
    assert.deepEqual(totals.baseline, study.comparison.baseline.outcomes);
    assert.deepEqual(totals.variant, study.comparison.variant.outcomes);
    const row = study.evidence.variant.find(item => item.combatantId === full.id && item.id === id);
    assert.equal(totals.fightsWithDice, row?.effectFights);
    assert.equal(totals.declarations, row?.declarations);
  }
  else
  {
    assert.equal(totals.baseline.eliminationWin, study.reversed.baselineWins);
    assert.equal(totals.variant.eliminationWin, study.reversed.variantWins);
  }
  return { ...totals, ...pairedScore(changes), examples };
}

const tarczownik = profile("Tarczownik");
const zabijaka = profile("Zabijaka");
assert.equal(selectDefaultDefense(tarczownik)?.immunity, 1);
assert.equal(selectDefaultDefense(zabijaka)?.immunity, 0);
const knight = profile("Rycerz: Miecznik");
assert.equal(selectDefaultDefense(knight)?.immunity, 2);

function adjustedShield(immunity: number)
{
  const copy = structuredClone(tarczownik);
  selectDefaultDefense(copy)!.immunity = immunity;
  return copy;
}

const decision = [
  { file: "tarczownik-1", opponent: tarczownik },
  { file: "tarczownik-0", opponent: adjustedShield(0) },
  { file: "tarczownik-2", opponent: adjustedShield(2) },
  { file: "zabijaka-0", opponent: zabijaka },
  { file: "rycerz-2", opponent: knight },
].map(({ file, opponent }) => {
  const defense = selectDefaultDefense(opponent)!;
  const edited = opponent.id === tarczownik.id && opponent !== tarczownik;
  const input = contrast(profile("Skrytobójca"), opponent, "weakPoint", 240001, 1000);
  const note = opponent.name + " · Niewrażliwość " + defense.immunity +
    (edited ? " (zmieniona tylko w kopii)." : " (z karty).") +
    " Bez wybranych postaw i stanów. Baza bez Ciosu W Słaby Punkt, wariant z nim. Pozostałe manewry zachowane. Porównaj eliminacje po obu stronach.";
  const study = save(input, file, note);
  const A = measure(study, "A");
  const B = measure(study, "B");
  if (opponent === tarczownik)
  {
    for (const kind of ["gain", "loss"] as const)
    {
      const seedStart = A.examples[kind];
      assert(seedStart !== undefined, "Missing paired example: " + kind);
      save({ ...input, seedStart, count: 1 }, kind === "gain" ? "zysk" : "strata",
        note + " Przykład wybrany po wyniku.");
    }
  }
  return { file, A, B };
});
save(contrast(profile("Zabójca"), tarczownik, "cunningTurn", 140043, 1), "finta-140043",
  "Wariant, runda 10. Sprawdź użycie Fortelu w teście Finty. Odjęcie premii przy stałych rzutach dotyczy tylko tego testu.", checkFeint);
writeFileSync(join(destination, "summary.json"), JSON.stringify({ inputs, decision }, null, 2), { flag: "wx" });
