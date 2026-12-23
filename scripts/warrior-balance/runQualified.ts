import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { join, resolve } from "node:path";
import { COMBAT_RULES_VERSION, DUEL_17_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { isProfileRule } from "@/domain/combat-lab/engine/profileRules";
import { maneuverOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import { runStudy } from "@/domain/combat-lab/analysis/designer/study";
import { exportStudy, replayStudy } from "@/domain/combat-lab/analysis/designer/receipt";
import { inspect, outsideSources } from "../catalog-local/rehearse";
import { revision } from "./revision";
import { measureMatrix, settings } from "./qualifiedMatrix";
import { panel, type measureCase } from "./panel";
import { runBatch } from "./priceBatch";
import { loadBalanceProfiles, type WarriorProfile } from "./profiles";

type Result = ReturnType<typeof measureCase>;
const confirmationLimit = 12;

/** Rank on screening only. Take at most one pair per sheet before opening the second seed band. */
function selectConfirmation(screen: Result[])
{
  const subjects = new Set<number>();
  const cases = [];
  for (const result of [...screen].sort((a, b) => Math.abs(b.screening.estimate.gap.pp) - Math.abs(a.screening.estimate.gap.pp)
    || a.position - b.position || a.pair - b.pair))
  {
    const { first, second } = result.screening.estimate;
    if (!first.usedFights || !second.usedFights || subjects.has(result.position)) continue;
    subjects.add(result.position);
    cases.push({ subject: result.position - 1, pair: result.pair - 1, confirm: true });
    if (cases.length === confirmationLimit) break;
  }
  return cases;
}

function checkRoster(previous: WarriorProfile[], current: WarriorProfile[])
{
  if (current.length !== 54 || previous.length !== current.length ||
      new Set(current.map(c => c.snapshot.id)).size !== current.length) throw new Error("Changed roster.");
  const available = (p: WarriorProfile) => p.snapshot.maneuvers.filter(m => !maneuverOmission(m, p.snapshot));
  return current.map((p, index) => {
    const { snapshot, position, projection, flags } = p;
    const before = previous[index];
    if (p.unresolved || p.missingReverse || snapshot.id !== before.snapshot.id || !projection || !available(p).length)
      throw new Error("Incomplete card projection.");
    const rules = available(p).filter(m => isProfileRule(m.warrior));
    return { position, name: snapshot.name, projection, flags, attack: snapshot.attackKind,
      shield: !!snapshot.usesShield, unarmed: !!snapshot.unarmedOffenseId, reload: !!snapshot.reloadAfterShot,
      before: available(before).length, selected: available(p).length - rules.length, final: available(p).length,
      additional: rules.map(({ id, name, grade }) => ({ id, name, grade })), pairs: p.pairs.length };
  });
}

function receipts(profiles: WarriorProfile[], out: string)
{
  const folder = join(out, "designer");
  mkdirSync(folder, { mode: 0o700 });
  for (const [i, p] of profiles.entries())
  {
    const pair = p.pairs[0];
    const change = pair ? { kind: "maneuvers" as const, firstId: pair.firstId, secondId: pair.secondId }
      : { kind: "damage" as const, delta: 2 };
    const study = runStudy({
      subject: p.snapshot, opponent: profiles[(i + 1) % profiles.length].snapshot, change, source: "roster",
      policyA: "balanced", policyB: "balanced", count: 10, seedStart: 196001, maxRounds: 8,
    });
    const data = exportStudy({ study, note: "Próba odtworzenia profilu wojownika. Wynik dotyczy wyłącznie wybranej pary." });
    if (!isDeepStrictEqual(JSON.parse(exportStudy(replayStudy(data))), JSON.parse(data))) throw new Error("Designer replay changed.");
    writeFileSync(join(folder, p.position + ".json"), data, { flag: "wx", mode: 0o600 });
  }
}

async function main()
{
  const { values, tokens } = parseArgs({ tokens: true, options: { input: { type: "string" }, out: { type: "string" } } });
  if (!values.input || !values.out || tokens.length !== 2) throw new Error("Specify --input and --out.");
  const source = realpathSync(values.input);
  const out = resolve(values.out);
  outsideSources(out, [source]);
  const commit = revision();
  const { hashes } = inspect(source);
  const digest = createHash("sha256").update(JSON.stringify(Object.entries(hashes).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0))).digest("hex");
  if (digest !== "278ef888c02cf34bcba0508e5a82233e3454646cbd42919ac6f933706c3c5ce1" ||
    COMBAT_RULES_VERSION !== "duel-18") throw new Error("Unreviewed source or engine.");
  const previous = loadBalanceProfiles(source, hashes);
  const profiles = loadBalanceProfiles(source, hashes, { projection: "qualified" });
  const cards = checkRoster(previous, profiles);
  mkdirSync(out, { mode: 0o700 });
  const save = (name: string, value: unknown) =>
    writeFileSync(join(out, name + ".json"), JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600 });
  const tasks = profiles.flatMap((p, subject) => p.pairs.map((_, pair) => ({ subject, pair, confirm: false })));
  save("inputs", { commit, node: process.version, rules: COMBAT_RULES_VERSION, priorRules: DUEL_17_RULES_VERSION,
    settings, panel, confirmationLimit, digest, hashes, cards, previous, profiles, tasks });
  receipts(profiles, out);
  console.log("Verified Designer round trips", cards.length, "price pairs", tasks.length);
  // These profiles already include declared fists. Avoid counting another copy of that same scenario.
  const selected = profiles.map(p => ({ ...p, unarmed: undefined }));
  const prices = runBatch(selected, tasks);
  const matrix = measureMatrix(previous, profiles);
  save("matrix", matrix);
  console.log("Ordered matchups", matrix.length);
  const screen = await prices;
  if (screen.length !== tasks.length || screen.some((r, i) => r.position !== tasks[i].subject + 1 || r.pair !== tasks[i].pair + 1))
    throw new Error("Incomplete price panel.");
  save("screen", screen);
  const shortlist = selectConfirmation(screen);
  save("shortlist", shortlist);
  console.log("Confirmation cases", shortlist.length);
  const confirmed = await runBatch(selected, shortlist);
  if (confirmed.some(result => !result.confirmation || !isDeepStrictEqual(result.screening,
    screen.find(s => s.position === result.position && s.pair === result.pair)?.screening))) throw new Error("Unstable screen.");
  save("confirmed", confirmed);
  if (commit !== revision() || !isDeepStrictEqual(inspect(source).hashes, hashes)) throw new Error("Study inputs changed.");
  const evidence = Object.fromEntries(["inputs", "matrix", "screen", "shortlist", "confirmed"].map(name =>
    [name, createHash("sha256").update(readFileSync(join(out, name + ".json"))).digest("hex")]));
  const result = {
    commit, digest, evidence, comparisons: matrix.length * settings.count, profiles: profiles.length, pairs: tasks.length,
    screen: screen.reduce((n, r) => n + r.screening.estimate.fightsPerArm * 3, 0),
    confirmation: confirmed.reduce((n, r) => n + r.confirmation!.estimate.fightsPerArm * 3, 0),
    repeatedScreen: confirmed.reduce((n, r) => n + r.screening.estimate.fightsPerArm * 3, 0),
    confirmed: confirmed.length, signals: confirmed.filter(r => !r.numericalGates.length).length,
  };
  save("complete", result);
  console.log(JSON.stringify(result));
}

main().catch(error => {
  console.error("Incomplete warrior study.", error instanceof Error ? error.message : "Invalid inputs");
  process.exitCode = 1;
});
