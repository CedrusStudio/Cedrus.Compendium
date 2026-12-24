import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSnapshotFromSelection, createSelection, duelCardAbilities } from "@/application/combat-lab/builder/combatantSelection";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { POWER_SCALES } from "@/domain/ai-character-generation/powerTiers";
import type { Character } from "@/domain/characters/Character";
import { conditionalProfileDescriptions, missingOffHandManeuvers, profileAttackSelection, qualifiedProfileChoices, sameWeaponPool } from "@/application/combat-lab/builder/combatantProfileChoices";
import { studySnapshotSchema } from "@/domain/combat-lab/analysis/designer/studySnapshotSchema";
import { comparisonManeuvers } from "@/domain/combat-lab/analysis/designer/variants";
import { selectDefaultDefense, selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { duelManeuver, maneuverOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import { defensiveMartialRank, isUnarmedAttack, martialValue } from "@/domain/combat-lab/engine/unarmed";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { toCharacter, type CharacterWithRelations, type CharacterWithoutRelations } from "@/persistence/mappings/characterMapping";

type ProfileLoadOptions = { projection: "qualified" };
type ProfileProjectionAudit = ReturnType<typeof qualifiedProfileChoices> & {
  conditionalProfiles: string[];
  missingOffHandManeuvers: string[];
};

type PricePair = { firstId: string; secondId: string; price: number };
type ProfileChoice = "stored-default" | "first-profile" | "stale-default" | "ambiguous-default" | "missing-profile";

export type WarriorProfile = {
  position: number;
  snapshot: CombatantSnapshot;
  unarmed?: CombatantSnapshot;
  unresolved: number;
  missingReverse: number;
  flags: string[];
  pairs: PricePair[];
  audit: ReturnType<typeof profileAudit>["audit"];
  projection?: ProfileProjectionAudit;
};

function readCollection<Row extends { id: string }>(
  directory: string, model: string, expectedHashes?: Readonly<Record<string, string>>,
): Map<string, Row>
{
  const path = join(directory, model + ".json");
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile())
    throw new Error("Missing regular profile collection: " + model);
  const bytes = readFileSync(path);
  if (expectedHashes && createHash("sha256").update(bytes).digest("hex") !== expectedHashes[model])
    throw new Error("Profile collection differs from verified export: " + model);

  let value: unknown;
  try { value = JSON.parse(bytes.toString("utf8")); }
  catch { throw new Error("Invalid profile collection JSON: " + model); }
  if (!Array.isArray(value)) throw new Error("Invalid profile collection: " + model);
  const rows = new Map<string, Row>();
  for (const row of value)
  {
    if (!row || typeof row.id !== "string" || !row.id.trim() || rows.has(row.id))
      throw new Error("Missing or repeated ID in profile collection: " + model);
    rows.set(row.id, row);
  }
  return rows;
}

function resolveDirect<Row>(ids: readonly string[], table: ReadonlyMap<string, Row>): Row[]
{
  return ids.flatMap(id => {
    const row = table.get(id);
    return row === undefined ? [] : [row];
  });
}

function profileChoice(rows: readonly { id: string }[], id: string | undefined): ProfileChoice
{
  if (rows.length === 0) return "missing-profile";
  if (!id) return "first-profile";
  const matches = rows.filter(row => row.id === id).length;
  return matches === 1 ? "stored-default" : matches === 0 ? "stale-default" : "ambiguous-default";
}

function equipmentLinks(ids: readonly string[], rows: readonly { id: string }[])
{
  const unique = new Set(ids);
  const resolved = new Set(rows.map(row => row.id)).size;
  return { linked: unique.size, resolved, unresolved: unique.size - resolved, duplicates: ids.length - unique.size };
}

function profileAudit(character: Character, snapshot: CombatantSnapshot, unresolved: number, missingReverse: number)
{
  const offenseId = selectDefaultOffense(snapshot)?.id;
  const offense = character.offenses.find(row => row.id === offenseId);
  const defenseId = selectDefaultDefense(snapshot)?.id;
  const defense = character.defenses.find(row => row.id === defenseId);
  const offenseChoice = profileChoice(character.offenses, character.defaultOffenseId);
  const defenseChoice = profileChoice(character.defenses, character.defaultDefenseId);
  const tags = new Set(character.tags.map(tag => tag.trim().toLowerCase()));
  const { weapons, armors, shields } = character.equipment;
  const membership = character.membershipSnapshot!;
  const weaponLinks = equipmentLinks(membership.weaponsIds, weapons);
  const armorLinks = equipmentLinks(membership.armorsIds, armors);
  const shieldLinks = equipmentLinks(membership.shieldsIds, shields);
  const perks = duelCardAbilities(character).perks;
  const martial = martialValue(snapshot.skills.attributes.martialArt);
  const defensiveMartial = defensiveMartialRank(perks);
  const hasDefensiveMartial = perks.some(perk => perk.name === "Defensywna walka wręcz");
  const weaponFocus = snapshot.warriorPerks?.weaponFocus ?? 0;
  const greaterFencing = snapshot.warriorPerks?.greaterFencing ?? 0;
  const untracedPerks = perks.filter(perk => !snapshot.eventNotes?.some(note =>
    note.name === perk.name && note.grade === perk.grade && note.support !== "manual")).length;
  const boxerGuard = snapshot.maneuvers.some(maneuver => maneuver.warrior === "boxerGuard");
  const shieldManeuver = snapshot.maneuvers.some(maneuver =>
    maneuver.warrior === "suddenCover" || maneuver.warrior === "shieldAttack" || maneuver.warrior === "tailTuck");
  const heavyArmorManeuver = snapshot.maneuvers.some(maneuver => maneuver.warrior === "steelClad");
  const rangedHint = ["dystansowy", "łucznik", "kusznik"].some(tag => tags.has(tag)) ||
    weapons.some(weapon => weapon.range > 1 || weapon.tags.includes("dystansowe"));
  const unarmedHint = tags.has("walczący-wręcz") || boxerGuard || hasDefensiveMartial ||
    snapshot.maneuvers.some(maneuver => maneuver.warrior === "relentlessBlows");
  const suppressedBuffs = character.activeBuffProfileIds.length;
  const suppressedModes = character.activeStanceModifierProfileIds.length + character.activeStateModifierProfileIds.length;
  const activeOtherModifiers = character.activeOtherModifierProfileIds.length;
  const flags: string[] = [];
  if (offenseChoice !== "stored-default") flags.push("offense-" + offenseChoice);
  if (defenseChoice !== "stored-default") flags.push("defense-" + defenseChoice);
  if (unresolved) flags.push("unresolved-ability-links");
  if (missingReverse) flags.push("missing-reverse-ability-links");
  if (Object.values(character.duelMembership ?? {}).some(counts => counts.duplicates)) flags.push("duplicate-ability-links");
  if ([weaponLinks, armorLinks, shieldLinks].some(links => links.unresolved || links.duplicates))
    flags.push("equipment-link-review");
  if (rangedHint && snapshot.attackKind === "melee") flags.push("ranged-card-projected-as-melee");
  if (unarmedHint && !isUnarmedAttack(snapshot)) flags.push("unarmed-choice-unverified");
  if (weaponLinks.linked) flags.push("linked-weapon-use-undeclared");
  if (snapshot.usesShield === undefined && (shieldLinks.linked || shieldManeuver || !!defense?.block))
    flags.push("shield-use-undeclared");
  if (armorLinks.linked || heavyArmorManeuver || !!defense?.protection) flags.push("heavy-armor-use-undeclared");
  if (!armorLinks.resolved && defense?.protection) flags.push("protection-without-linked-armor");
  if (unarmedHint && martial) flags.push("martial-parry-and-damage-unverified");
  if (hasDefensiveMartial) flags.push("defensive-martial-parry-unverified");
  if (weaponFocus) flags.push("weapon-focus-not-added");
  if (greaterFencing) flags.push("greater-fencing-total-unverified");
  if (untracedPerks) flags.push("perk-contribution-unverified");
  if (!snapshot.balance) flags.push("balance-talent-missing");
  if (character.stances.length || character.states.length) flags.push("card-modes-not-selected");
  if (character.powers.length) flags.push("card-powers-not-selected");
  if (suppressedBuffs) flags.push("stored-buffs-not-selected");
  if (suppressedModes) flags.push("stored-mode-modifiers-not-selected");
  if (activeOtherModifiers) flags.push("stored-other-modifiers-selected");

  const audit = {
    offenseChoice,
    defenseChoice,
    equipment: {
      weapons: weaponLinks,
      armors: armorLinks,
      shields: shieldLinks,
      matchingWeaponPools: weapons.filter(weapon =>
        sameWeaponPool(offense?.leadingWeapon, weapon.offense) || sameWeaponPool(offense?.secondaryWeapon, weapon.offense)).length,
      matchingArmorProtection: armors.filter(armor => armor.protection === defense?.protection).length,
      matchingArmorImmunity: armors.filter(armor => armor.immunity === defense?.immunity).length,
      matchingArmorResistance: armors.filter(armor => armor.resistance === defense?.resistance).length,
      matchingShieldBlock: shields.filter(shield => shield.block === defense?.block).length,
      matchingShieldResistance: shields.filter(shield => shield.resistance === defense?.resistance).length,
      linkedHeavyArmors: armors.filter(armor => armor.tags.includes("ciężkie")).length,
      shieldManeuver,
      heavyArmorManeuver,
    },
    modifiers: { suppressedBuffs, suppressedModes, activeOtherModifiers },
    bonuses: {
      martial,
      storedParry: defense?.parry,
      storedBlock: defense?.block,
      storedProtection: defense?.protection,
      storedImmunity: defense?.immunity,
      storedResistance: defense?.resistance,
      storedDefenseBonus: defense?.bonus,
      storedWeaponBonuses: offense ? [offense.leadingWeapon.bonus, ...(offense.secondaryWeapon ? [offense.secondaryWeapon.bonus] : [])] : [],
      storedDamageBonuses: offense ? [offense.damageBonus.bonus, ...(offense.additionalDamageBonus ? [offense.additionalDamageBonus.bonus] : [])] : [],
      defensiveMartial,
      weaponFocus,
      greaterFencing,
      untracedPerks,
    },
    omittedManeuvers: snapshot.maneuvers.filter(maneuver => maneuverOmission(maneuver, snapshot)).length,
  };
  return { flags, audit };
}

function checkedSnapshot(snapshot: CombatantSnapshot, position: number, label: string): CombatantSnapshot
{
  // Keep the mapped runtime values, including historical null cooldowns.
  if (!studySnapshotSchema.safeParse(snapshot).success)
    throw new Error("Invalid " + label + " balance snapshot at warrior position " + position + ".");
  return snapshot;
}

export function pricePairs(snapshot: CombatantSnapshot): PricePair[]
{
  const eligible = comparisonManeuvers(snapshot);
  return eligible.flatMap((first, i) => eligible.slice(i + 1)
    .filter(second => second.price === first.price)
    .map(second => ({ firstId: first.id, secondId: second.id, price: first.price })));
}

/** Read only direct card links. Coverage checks can also include non-warriors. */
export function loadDuelCards(
  directory: string, expectedHashes: Readonly<Record<string, string>> | undefined, cohort: "warriors" | "all",
): Character[]
{
  loadPlugins();
  const read = <Row extends { id: string }>(model: string) => readCollection<Row>(directory, model, expectedHashes);
  const characters = read<CharacterWithoutRelations>("Character");
  const weapons = read<CharacterWithRelations["weapons"][number]>("Weapon");
  const armors = read<CharacterWithRelations["armors"][number]>("Armor");
  const shields = read<CharacterWithRelations["shields"][number]>("Shield");
  const maneuvers = read<CharacterWithRelations["maneuvers"][number]>("Maneuver");
  const perks = read<CharacterWithRelations["perks"][number]>("Perk");
  const stances = read<CharacterWithRelations["stances"][number]>("Stance");
  const states = read<CharacterWithRelations["states"][number]>("State");
  const spells = read<CharacterWithRelations["spells"][number]>("Spell");
  const powers = read<CharacterWithRelations["powerSpecifications"][number]>("PowerSpecification");
  const tagSet = new Set(POWER_SCALES.find(scale => scale.category === "wojownik")!.tags);
  const cards = [...characters.values()].filter(row => cohort === "all" || row.tags.some(tag => tagSet.has(tag.trim().toLowerCase())));
  return cards.map(row => toCharacter({
    ...row,
    apiKeys: [],
    race: null,
    maneuvers: resolveDirect(row.maneuversIds, maneuvers),
    perks: resolveDirect(row.perksIds, perks),
    stances: resolveDirect(row.stancesIds, stances),
    states: resolveDirect(row.statesIds, states),
    spells: resolveDirect(row.spellsIds, spells),
    powerSpecifications: resolveDirect(row.powerSpecificationsIds, powers),
    weapons: resolveDirect(row.weaponsIds, weapons),
    armors: resolveDirect(row.armorsIds, armors),
    shields: resolveDirect(row.shieldsIds, shields),
    inventory: [],
    mounts: [],
  }));
}

/** Preserve direct-ID order. The default projection reproduces W17's selections. */
export function loadBalanceProfiles(
  directory: string, expectedHashes?: Readonly<Record<string, string>>, options?: ProfileLoadOptions,
): WarriorProfile[]
{
  return loadDuelCards(directory, expectedHashes, "warriors").map((character, index) => {
    const position = index + 1;
    const selection = createSelection(character.id, character.name);
    const historical = options?.projection !== "qualified";
    function build(pick: typeof selection)
    {
      const result = buildSnapshotFromSelection(character, pick);
      if (historical)
        result.maneuvers = duelCardAbilities(character).maneuvers.map(m => duelManeuver(toManeuverDefinition(m), false, true));
      return result;
    }
    const baseline = build(selection);
    const choices = options?.projection === "qualified" ? qualifiedProfileChoices(duelCardAbilities(character), baseline) : undefined;
    const attackChoice = choices?.attack && profileAttackSelection(choices.attack.kind, choices.attack.offenseId);
    const snapshot = checkedSnapshot(choices?.attack || choices?.shield
      ? build({ ...selection, ...attackChoice, usesShield: choices.shield?.usesShield })
      : baseline, position, choices ? "qualified" : "default");
    const chosenOffenseId = selectDefaultOffense(snapshot)?.id;
    const chosenDefenseId = selectDefaultDefense(snapshot)?.id;
    const sourceOffense = character.offenses.find(offense => offense.id === chosenOffenseId);
    const projection = choices && {
      ...choices,
      conditionalProfiles: conditionalProfileDescriptions(
        sourceOffense,
        character.defenses.find(defense => defense.id === chosenDefenseId),
      ),
      missingOffHandManeuvers: missingOffHandManeuvers(character, sourceOffense),
    };
    const counts = Object.values(character.duelMembership ?? {});
    const unresolved = counts.reduce((total, entry) => total + entry.unresolved, 0);
    const missingReverse = counts.reduce((total, entry) => total + entry.directWithoutReverse, 0);
    const { flags, audit } = profileAudit(character, snapshot, unresolved, missingReverse);
    const pairs = pricePairs(snapshot);
    const offense = selectDefaultOffense(snapshot);
    const unarmed = offense && snapshot.maneuvers.some(maneuver => maneuver.warrior === "boxerGuard")
      ? build({ ...selection, unarmedOffenseId: offense.id }) : undefined;
    if (unarmed && !isUnarmedAttack(unarmed)) flags.push("unarmed-sensitivity-unavailable");
    return {
      position, snapshot, unresolved, missingReverse, flags, pairs, audit,
      ...(projection ? { projection } : {}),
      ...(unarmed && isUnarmedAttack(unarmed) ? { unarmed: checkedSnapshot(unarmed, position, "unarmed") } : {}),
    };
  });
}
