import type { Character } from "@/domain/characters/Character";
import type { Offense, WeaponOffense } from "@/domain/characters/combat/Offense";
import { canFocusOffense } from "@/domain/characters/combat/warriorPerks";
import { selectDefaultDefense, selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { defensiveMartialRank, unarmedBaseDice } from "@/domain/combat-lab/engine/unarmed";
import { isAdvancedShot } from "@/domain/combat-lab/engine/advancedShots";

export type ProfileAttackKind = "rangedPhysical" | "unarmed";
type AttackBasis = "offense-name" | "card-tag" | "linked-weapon" | "ability";
type AttackChoice = {
  kind: ProfileAttackKind;
  offense?: Offense;
  basis?: AttackBasis;
  evidence: string[];
};

export function profileAttackKind(name: string): ProfileAttackKind | undefined
{
  if (/(?:^|[^\p{L}])(?:pięści(?:ami)?|bez broni)(?!\p{L})/iu.test(name)) return "unarmed";
  if (/(?:^|[^\p{L}])(?:łuk(?:iem)?|kusz[ayąę]|strzał|dystans fizyczny)(?!\p{L})/iu.test(name)) return "rangedPhysical";
}

export function sameWeaponPool(pool: WeaponOffense | undefined, weapon: WeaponOffense): boolean
{
  return !!pool && pool.amount === weapon.amount && pool.grade === weapon.grade && pool.bonus === weapon.bonus &&
    pool.isPhantom === weapon.isPhantom && pool.critical.power === weapon.critical.power && pool.critical.range === weapon.critical.range;
}

function genericOffenseName(name: string): boolean
{
  return name.trim() === "" || /^(?:podstawow[ay]|domyśln[ay]|ofensywa|profil|atak)(?: \d+)?$/iu.test(name.trim());
}

export function selectedAttackChoices(card: Character, snapshot: CombatantSnapshot): AttackChoice[]
{
  const tags = new Set(card.tags.map(tag => tag.trim().toLowerCase()));
  const rangedTags = ["dystansowy", "łucznik", "kusznik"].filter(tag => tags.has(tag));
  const unarmedTags = tags.has("walczący-wręcz") ? ["walczący-wręcz"] : [];
  const { weapons } = card.equipment;
  const rangedWeapons = weapons.filter(weapon => weapon.tags.includes("dystansowe") || profileAttackKind(weapon.name) === "rangedPhysical");
  const maneuvers = snapshot.maneuvers.filter(maneuver => maneuver.simulatable !== false);
  const rangedAbilities = maneuvers.filter(({ warrior }) =>
    warrior === "sureShot" || warrior === "steadyShot" || isAdvancedShot(warrior)).map(({ name }) => name);
  const unarmedAbilities = [
    ...(defensiveMartialRank(card.perks) > 0 ? ["Defensywna walka wręcz"] : []),
    ...maneuvers.filter(({ warrior }) => warrior === "boxerGuard" || warrior === "relentlessBlows").map(({ name }) => name),
  ];
  const selected = selectDefaultOffense(snapshot);
  const selectedSource = card.offenses.find(profile => profile.id === selected?.id);
  const soleGenericOffense = card.offenses.length === 1 && selectedSource && genericOffenseName(selectedSource.name)
    ? selectedSource : undefined;

  return ([
    { kind: "rangedPhysical", tags: rangedTags, gear: rangedWeapons, abilities: rangedAbilities },
    { kind: "unarmed", tags: unarmedTags, gear: [], abilities: unarmedAbilities },
  ] as const).map(({ kind, tags, gear, abilities }): AttackChoice => {
    const named = card.offenses.filter(offense => profileAttackKind(offense.name) === kind);
    const namedChoice = named.find(offense => offense.id === selected?.id) ?? (named.length === 1 ? named[0] : undefined);
    const gearMatches = card.offenses.filter(offense => genericOffenseName(offense.name) &&
      gear.some(weapon => sameWeaponPool(offense.leadingWeapon, weapon.offense)) &&
      !weapons.some(weapon => !rangedWeapons.includes(weapon) && sameWeaponPool(offense.leadingWeapon, weapon.offense)));
    const gearChoice = gearMatches.length === 1 ? gearMatches[0] : undefined;
    const evidence = [...new Set([
      ...named.map(offense => `ofensywa „${offense.name}”`),
      ...tags.map(tag => `tag „${tag}”`),
      ...gear.map(weapon => weapon.name),
      ...abilities,
    ])];
    const offense = namedChoice ?? gearChoice ?? (evidence.length ? soleGenericOffense : undefined);
    const basis = namedChoice ? "offense-name" : gearChoice ? "linked-weapon" : tags.length ? "card-tag" : "ability";

    return offense && canFocusOffense(card.offenses, offense.id)
      ? { kind, offense, basis, evidence }
      : { kind, evidence };
  });
}

export function conditionalProfileDescriptions(
  ...profiles: ({ description?: string } | undefined)[]
): string[]
{
  return profiles.flatMap(profile =>
    profile?.description && /strzał raz na|flanking|uniki przeciw jednemu celowi/iu.test(profile.description)
      ? [profile.description] : []);
}

export function missingOffHandManeuvers(card: Character, offense?: Offense): string[]
{
  const offHand = offense?.secondaryWeapon;
  if (!offense || (offHand && offHand.amount > 0 && offHand.grade > 0)) return [];
  return [...new Set(card.maneuvers.filter(maneuver =>
    /w niewiodącej ręce|w różnych rękach/iu.test(maneuver.description ?? "")).map(maneuver => maneuver.name))];
}

export function profileAttackSelection(kind: ProfileAttackKind, offenseId: string)
{
  return kind === "unarmed"
    ? { attackKind: "melee" as const, offenseId, unarmedOffenseId: offenseId }
    : { attackKind: kind, offenseId };
}

/** A named shield defense and a matching linked shield establish the choice for this defense. */
export function shieldDefenseChoice(card: Character, snapshot: CombatantSnapshot)
{
  const defense = selectDefaultDefense(snapshot);
  if (!defense?.id || card.defenses.filter(profile => profile.id === defense.id).length !== 1) return;
  const stored = card.defenses.find(profile => profile.id === defense.id);
  if (!stored || !/(?:^|[^\p{L}])z tarczą(?!\p{L})/iu.test(stored.name) || stored.block <= 0 ||
    /(?:^|[^\p{L}])bez tarczy(?!\p{L})/iu.test(stored.name)) return;
  const matching = card.equipment.shields.filter(shield => shield.block === stored.block &&
    (!card.membershipSnapshot || card.membershipSnapshot.shieldsIds.includes(shield.id)));
  if (matching.length !== 1) return;
  return { usesShield: true as const, defenseId: stored.id, evidence: [stored.name, matching[0].name] };
}

export function qualifiedProfileChoices(card: Character, baseline: CombatantSnapshot)
{
  const choices = selectedAttackChoices(card, baseline).filter(choice => choice.evidence.length > 0);
  const storedOffense = card.defaultOffenseId && canFocusOffense(card.offenses, card.defaultOffenseId)
    ? card.defaultOffenseId : undefined;
  const reviewed = choices.map(choice => {
    const { offense, basis, kind } = choice;
    if (!offense) return { ...choice, reason: "profile-not-identified" };
    if (basis === "ability") return { ...choice, reason: "insufficient-profile-evidence" };
    if (storedOffense && storedOffense !== offense.id) return { ...choice, reason: "stored-offense-conflict" };
    if (kind === "unarmed" && basis !== "offense-name" && unarmedBaseDice(offense) > 0)
      return { ...choice, reason: "unarmed-damage-dice" };
    return choice;
  });
  const candidates = reviewed.filter(choice => !("reason" in choice));
  const selected = candidates.length === 1 ? candidates[0] : undefined;
  const attack = selected?.offense && selected.basis && {
    kind: selected.kind,
    offenseId: selected.offense.id,
    basis: selected.basis,
    evidence: selected.evidence,
  };
  return {
    attack,
    shield: shieldDefenseChoice(card, baseline),
    unresolvedAttacks: reviewed.filter(choice => choice.kind !== attack?.kind)
      .map(choice => ({
        kind: choice.kind, evidence: choice.evidence,
        reason: "reason" in choice ? choice.reason : "conflicting-kinds",
      })),
  };
}
