import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Character } from "@/domain/characters/Character";
import type { Maneuver } from "@/domain/characters/combat/Maneuver";
import type { Perk } from "@/domain/characters/Perk";
import { selectDefaultDefense, selectDefaultOffense, toCombatantSnapshot, type SnapshotOptions } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { isUnarmedAttack } from "@/domain/combat-lab/engine/unarmed";

type Card = Omit<Character, "maneuvers" | "perks" | "stances" | "states"> & {
  maneuversIds: string[];
  perksIds: string[];
  stancesIds: string[];
  statesIds: string[];
};

const focalCards = ["Szelma", "Skrytobójca", "Zabójca", "Assassyn", "Niszczyciel"];
const opponents = ["Zabijaka", "Pięściarz", "Kusznik", "Tarczownik", "Two-weapon profile"];
const baselineNames = ["Sztuka Zabijania", "Przełamanie Gardy"];
const candidateRanks = new Map([
  ["Podstępny Zwrot", [1, 2, 3]], ["Krwawiący Cios", [1, 2, 3]], ["Fałszywy Zwód", [1]],
  ["Podrzynanie", [1]], ["Ruch Skrytobójcy", [1]], ["Śmiartelna Precyzja", [1]], ["Cios W Słaby Punkt", [1]],
  ["Wszystko na Jedną Kartę", [2, 3]], ["Szósty Zmysł", [1]],
]);

function unique<T>(values: T[], label: string): T
{
  assert.equal(values.length, 1, `Expected one ${label}; found ${values.length}.`);
  return values[0]!;
}

export function loadProfiles(ledgerRoot: string, extraOpponents: readonly string[] = [])
{
  const ledger = JSON.parse(readFileSync(join(ledgerRoot, "evidence-sha256.json"), "utf8")) as { files: Record<string, string> };
  const inputs: Record<string, string> = {};
  function readRows<T>(name: string): T[]
  {
    const path = unique(Object.keys(ledger.files).filter(key =>
      /^operation\/post\/[\w-]+\/\w+\.json$/u.test(key) && key.endsWith(`/${name}.json`)), name);
    const bytes = readFileSync(join(ledgerRoot, path));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), ledger.files[path], `Digest mismatch for ${path}.`);
    const rows: unknown = JSON.parse(bytes.toString("utf8"));
    assert(Array.isArray(rows), `Expected a collection for ${name}.`);
    inputs[path] = ledger.files[path]!;
    return rows;
  }

  const cards = readRows<Card>("Character");
  const maneuvers = readRows<Maneuver>("Maneuver");
  const perks = readRows<Perk>("Perk");
  const modes = new Map([
    ...readRows<{ id: string; name: string; grade: number }>("Stance"),
    ...readRows<{ id: string; name: string; grade: number }>("State"),
  ].map(({ id, name, grade }) => [id, { name, grade }]));

  const hasBothWeapons = (offense: Card["offenses"][number]) => offense.leadingWeapon.amount > 0 &&
    (offense.secondaryWeapon?.amount ?? 0) > 0 && (offense.secondaryWeapon?.grade ?? 0) > 0;
  const dualist = unique(cards.filter(card => card.name === "Dualista"), "Dualista card");
  const dualWield = cards.flatMap(card => card.offenses.filter(hasBothWeapons).map(offense => ({ card, offense })));
  const authoredTwoWeapon = dualWield.find(({ card, offense }) => card.id === dualist.id && offense.id === card.defaultOffenseId)
    ?? (dualWield.length === 1 ? dualWield[0] : undefined);

  const opponentsInStudy = [...opponents, ...extraOpponents];
  const profiles = [...focalCards, ...opponentsInStudy].flatMap(name => {
    const privateProfile = name === "Two-weapon profile";
    const card = privateProfile ? authoredTwoWeapon?.card : unique(cards.filter(card => card.name === name), `${name} card`);
    if (!card) return [];

    const offense = (privateProfile ? authoredTwoWeapon?.offense :
      card.offenses.find(profile => profile.id === card.defaultOffenseId)) ?? unique(card.offenses, `${name} offense`);
    const defense = card.defenses.find(profile => profile.id === card.defaultDefenseId) ?? unique(card.defenses, `${name} defense`);
    const ranged = name === "Kusznik";
    const unarmed = name === "Pięściarz" || name === "Niszczyciel";
    if (ranged) assert(card.tags.includes("kusznik") && /strzał raz na 2 tury/iu.test(offense.description ?? ""));
    if (unarmed) assert(card.tags.includes("walczący-wręcz"));
    if (name === "Tarczownik") assert(defense.block > 0 && /Atak Tarczą/iu.test(card.description ?? ""));

    const selectedManeuvers = card.maneuversIds.map(id => unique(maneuvers.filter(maneuver => maneuver.id === id), `${name} maneuver ${id}`));
    const selectedPerks = card.perksIds.map(id => unique(perks.filter(perk => perk.id === id), `${name} perk ${id}`));
    const options: SnapshotOptions = {
      attackKind: ranged ? "rangedPhysical" : "melee",
      offenseId: offense.id,
      ...(unarmed && { unarmedOffenseId: offense.id }),
      ...(name === "Tarczownik" && { usesShield: true }),
      ...(privateProfile && { usesShield: false }),
    };
    const snapshot = toCombatantSnapshot({
      ...card, id: privateProfile ? "authored-two-weapon-opponent" : card.id, name,
      defaultDefenseId: defense.id, maneuvers: selectedManeuvers, perks: selectedPerks, powers: [], stances: [], states: [],
      ...(privateProfile && { offenses: [{ ...offense, name, description: undefined }],
        defenses: [{ ...defense, name: "Authored defense", description: undefined }] }),
    }, options);

    assert.equal(selectDefaultOffense(snapshot)?.id, offense.id);
    assert.equal(selectDefaultDefense(snapshot)?.id, defense.id);
    assert.equal(isUnarmedAttack(snapshot), unarmed);
    assert.equal(Boolean(snapshot.reloadAfterShot), ranged);
    assert(!privateProfile || hasBothWeapons(selectDefaultOffense(snapshot)!));
    return [{
      name, snapshot,
      isOpponent: opponentsInStudy.includes(name),
      selection: { attack: unarmed ? "unarmed" : snapshot.attackKind, offense: selectDefaultOffense(snapshot),
        defense: selectDefaultDefense(snapshot), reload: Boolean(snapshot.reloadAfterShot), shield: snapshot.usesShield ?? "unspecified",
        maxHp: snapshot.maxHp, barrier: snapshot.barrier, artifice: snapshot.skills.attributes.artifice,
        unselectedStances: card.stancesIds.map(id => modes.get(id) ?? { missingId: id }),
        unselectedStates: card.statesIds.map(id => modes.get(id) ?? { missingId: id }),
        unselectedPowerCount: card.powers.length,
        unmodeledProfileText: [offense.description, defense.description].filter(description =>
          description && !/strzał raz na 2 tury/iu.test(description)),
      },
    }];
  });

  const focalProfiles = profiles.filter(profile => !profile.isOpponent);
  const baseline = focalProfiles.flatMap(profile => profile.snapshot.maneuvers
    .filter(({ name }) => baselineNames.includes(name)).map(maneuver => ({ profile, maneuver })));
  const candidate = focalProfiles.flatMap(profile => profile.snapshot.maneuvers
    .filter(({ name, grade }) => candidateRanks.get(name)?.includes(grade)).map(maneuver => ({ profile, maneuver })));
  assert.equal(baseline.length, 4, "Expected the four post-M10 baseline assignments.");
  assert.equal(candidate.length, 22, "Expected the 22 post-M10 candidate assignments.");
  assert.equal(new Set(candidate.map(({ maneuver }) => `${maneuver.name}:${maneuver.grade}`)).size, 14);

  return { inputs, profiles, baseline, candidate, opponents: profiles.filter(profile => profile.isOpponent),
    twoWeaponCoverage: { dualistHasSecondaryWeapon: dualist.offenses.some(hasBothWeapons),
      authoredProfilesFound: dualWield.length, included: Boolean(authoredTwoWeapon) } };
}
