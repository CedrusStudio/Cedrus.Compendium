import type { Character } from "@/domain/characters/Character";
import { canFocusOffense } from "@/domain/characters/combat/warriorPerks";
import { toOffenseString, type Offense, type WeaponOffense } from "@/domain/characters/combat/Offense";
import { formatCombatOffense } from "@/application/common/combat/CombatProfileBreakdown";
import { selectDefaultDefense, selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { defensiveMartialRank, isUnarmedAttack, martialValue } from "@/domain/combat-lab/engine/unarmed";
import { STEEL_PROTECTION_COST } from "@/domain/combat-lab/engine/warriorTactics";
import type { CombatantSelection } from "./combatantSelection";

const rangedTags = ["dystansowy", "łucznik", "kusznik"];
const unarmedTag = "walczący-wręcz";
const manualPerks = new Set([
  "Potężne Uderzenie", "Napiętnowane Mięśnie", "Odpowiednia Dźwignia", "Doświadczony Walczak",
  "Profesjonalizm", "Sztuka Walki", "Zwodnicza Technika", "Wyrobiony Instynkt", "Nieumarły",
]);

type SuggestedKind = "rangedPhysical" | "unarmed";
type ProfileSuggestion = { kind: SuggestedKind; offenseId: string; offenseName: string };

export type CombatantProfileReview = {
  warnings: string[];
  details: string[];
  suggestions: ProfileSuggestion[];
  shieldManeuvers: string[];
  showShieldChoice: boolean;
  showHeavyArmorChoice: boolean;
};

function attackHint(name: string): SuggestedKind | undefined
{
  if (/(?:^|[^\p{L}])(?:pięści(?:ami)?|bez broni)(?!\p{L})/iu.test(name)) return "unarmed";
  if (/(?:^|[^\p{L}])(?:łuk(?:iem)?|kusz[ayą]|kuszy|strzał|dystans fizyczny)(?!\p{L})/iu.test(name)) return "rangedPhysical";
}

function pickSuggestedOffense(kind: SuggestedKind, card: Character, selected?: Offense): Offense | undefined
{
  const matching = card.offenses.filter(offense => attackHint(offense.name) === kind);
  const name = selected?.name.trim();
  const genericName = !name || /^(?:podstawow[ay]|domyśln[ay]|ofensywa|profil|atak)(?: \d+)?$/iu.test(name);
  const candidate = matching.find(offense => offense.id === selected?.id)
    ?? (matching.length === 1 ? matching[0] : undefined)
    ?? (card.offenses.length === 1 && genericName ? selected : undefined);
  return candidate && canFocusOffense(card.offenses, candidate.id) ? candidate : undefined;
}

function sameWeaponPool(pool: WeaponOffense | undefined, weapon: WeaponOffense): boolean
{
  return !!pool && pool.amount === weapon.amount && pool.grade === weapon.grade && pool.bonus === weapon.bonus &&
    pool.isPhantom === weapon.isPhantom && pool.critical.power === weapon.critical.power && pool.critical.range === weapon.critical.range;
}

function missingLinks(ids: readonly string[], entries: readonly { id: string }[]): number
{
  const resolved = new Set(entries.map(entry => entry.id));
  return [...new Set(ids)].filter(id => !resolved.has(id)).length;
}

export function reviewCombatantProfile(
  card: Character, snapshot: CombatantSnapshot, selection?: CombatantSelection,
): CombatantProfileReview
{
  const warnings: string[] = [];
  const details: string[] = [];
  const suggestions: ProfileSuggestion[] = [];
  const selectedOffense = selectDefaultOffense(snapshot);
  const selectedDefense = selectDefaultDefense(snapshot);
  const offense = card.offenses.find(profile => profile.id === selectedOffense?.id);
  const defense = card.defenses.find(profile => profile.id === selectedDefense?.id);
  const { weapons, shields, armors, mounts, inventory } = card.equipment;
  const links = card.membershipSnapshot;
  const equipmentGaps = links ? missingLinks(links.weaponsIds, weapons) + missingLinks(links.shieldsIds, shields) +
    missingLinks(links.armorsIds, armors) + missingLinks(links.mountsIds, mounts) + missingLinks(links.inventoryIds, inventory) : 0;
  const maneuvers = snapshot.maneuvers.filter(maneuver => maneuver.simulatable !== false);
  const shieldManeuvers = [...new Set(maneuvers.filter(({ warrior }) =>
    warrior === "shieldAttack" || warrior === "suddenCover" || warrior === "tailTuck").map(({ name }) => name))];
  const steelClad = maneuvers.some(({ warrior }) => warrior === "steelClad");
  const showShieldChoice = shieldManeuvers.length > 0 || !!defense?.block || !!selectedDefense?.block ||
    shields.length > 0 || !!links?.shieldsIds.length || snapshot.usesShield !== undefined;
  const heavyArmor = armors.some(armor => armor.tags.includes("ciężkie"));
  const showHeavyArmorChoice = steelClad || heavyArmor || snapshot.usesHeavyArmor !== undefined;

  if (!offense || !defense) warnings.push("Karta ma niepełne dane. Brakuje profilu " +
    (!offense && !defense ? "ataku i obrony." : !offense ? "ataku." : "obrony."));
  if ((offense && !canFocusOffense(card.offenses, offense.id)) ||
    (defense && (!defense.id || card.defenses.filter(profile => profile.id === defense.id).length !== 1)))
    warnings.push("Wybrany profil ma pusty lub powtórzony identyfikator. Sprawdź zapis na karcie.");
  const requestedOffense = selection?.offenseId ?? card.defaultOffenseId;
  const requestedDefense = selection?.defenseId ?? card.defaultDefenseId;
  if ((requestedOffense && requestedOffense !== offense?.id) || (requestedDefense && requestedDefense !== defense?.id))
    warnings.push("Wskazany profil jest niedostępny. Sprawdź profil zastępczy używany w tej walce.");
  const abilityGaps = Object.values(card.duelMembership ?? {}).reduce((sum, membership) => sum + membership.unresolved, 0);
  if (abilityGaps || equipmentGaps)
    warnings.push(`Nierozpoznane odwołania na karcie · zdolności ${abilityGaps} · wyposażenie ${equipmentGaps}.`);

  const tags = new Set(card.tags.map(tag => tag.trim().toLowerCase()));
  const perks = card.perks;
  const martialRank = defensiveMartialRank(perks);
  const rangedEvidence = [
    ...rangedTags.filter(tag => tags.has(tag)).map(tag => `tag „${tag}”`),
    ...weapons.filter(weapon => weapon.tags.includes("dystansowe") || attackHint(weapon.name) === "rangedPhysical").map(weapon => weapon.name),
    ...maneuvers.filter(({ warrior }) => warrior === "sureShot" || warrior === "steadyShot").map(({ name }) => name),
  ];
  const unarmedEvidence = [
    ...(tags.has(unarmedTag) ? [`tag „${unarmedTag}”`] : []),
    ...(martialRank > 0 ? ["Defensywna walka wręcz"] : []),
    ...maneuvers.filter(({ warrior }) => warrior === "boxerGuard" || warrior === "relentlessBlows").map(({ name }) => name),
  ];
  const isUnarmed = isUnarmedAttack(snapshot);
  const selectedKind = isUnarmed ? "unarmed" : snapshot.attackKind;
  const selectedHint = offense && attackHint(offense.name);
  for (const [kind, signals] of [["rangedPhysical", rangedEvidence], ["unarmed", unarmedEvidence]] as const)
  {
    if (kind === selectedKind) continue;
    const names = card.offenses.filter(profile => attackHint(profile.name) === kind).map(profile => `ofensywa „${profile.name}”`);
    const evidence = [...new Set([...names, ...signals])];
    if (!evidence.length) continue;
    const label = kind === "rangedPhysical" ? "fizyczny strzał" : "atak bez broni";
    const shownEvidence = evidence.slice(0, 3).join(", ");
    warnings.push(selectedHint === kind
      ? `Nazwa wybranej ofensywy wskazuje na ${label}. Sprawdź deklarację ataku.`
      : `Karta wskazuje na możliwy ${label} (${shownEvidence}). Wybierz wariant do tej walki.`);
    const candidate = pickSuggestedOffense(kind, card, offense);
    if (candidate) suggestions.push({ kind, offenseId: candidate.id, offenseName: candidate.name });
  }

  if (showShieldChoice && snapshot.usesShield === undefined)
    warnings.push(`Ustal, czy postać używa tarczy. Zapisany blok (${defense?.block ?? "brak"}) pozostaje częścią profilu.`);
  if (snapshot.usesShield === true && !selectedDefense?.block)
    warnings.push("Zadeklarowano tarczę. Wybrana obrona ma blok 0 lub nie ma profilu obrony.");
  if (snapshot.usesShield === false && !!selectedDefense?.block)
    warnings.push(`Wybrano walkę bez tarczy. Lab zachowuje blok ${selectedDefense.block} z profilu. Sprawdź jego źródło.`);
  if (snapshot.usesShield === true && shields.length === 0)
    details.push("Na karcie brakuje powiązanej tarczy. Użycie tarczy pochodzi z deklaracji do tej walki.");
  if (heavyArmor && snapshot.usesHeavyArmor !== true && !steelClad)
    details.push("Na karcie jest ciężka zbroja. Potwierdź jej użycie w tej walce, jeśli dotyczy wybranej obrony.");
  if (steelClad)
  {
    if ((selectedDefense?.protection ?? 0) < STEEL_PROTECTION_COST)
      warnings.push(`Zakuty W Stal wymaga ${STEEL_PROTECTION_COST} niewydanych punktów pancerza. Ochrona na start · ${selectedDefense?.protection ?? 0}.`);
    else if (snapshot.usesHeavyArmor !== true)
      warnings.push("Zakuty W Stal wymaga deklaracji użycia ciężkiej zbroi.");
    if (snapshot.usesHeavyArmor === true && !heavyArmor)
      details.push("Karta nie potwierdza typu ciężkiej zbroi. Sprawdź sprzęt dla tej deklaracji.");
  }
  if (defense && defense.protection > 0 && armors.length === 0)
    details.push(`Pancerz ${defense.protection} wpisano w obronie. Brak powiązanej zbroi.`);
  if (tags.has("jeździec") && mounts.length === 0)
    details.push("Karta ma tag „jeździec” bez powiązanego wierzchowca. Profil pojedynku dotyczy walki pieszej.");

  const linkedEquipment = [...weapons, ...shields, ...armors].map(item => item.name).filter(Boolean);
  if (linkedEquipment.length) details.push(`Sprzęt powiązany z kartą · ${linkedEquipment.join(", ")}. Potwierdź użycie w wybranym profilu.`);
  const [weapon] = weapons;
  if (offense && weapon && weapons.length === 1 && !isUnarmed &&
    !sameWeaponPool(offense.leadingWeapon, weapon.offense) && !sameWeaponPool(offense.secondaryWeapon, weapon.offense))
    details.push(`Pula broni w ofensywie (${toOffenseString(offense.leadingWeapon) || "—"}) różni się od puli „${weapon.name}” (${toOffenseString(weapon.offense) || "—"}). Sprawdź wpis na karcie.`);
  const [shield] = shields;
  if (defense && shield && shields.length === 1 && (shield.block !== defense.block || shield.resistance !== defense.resistance))
    details.push(`Blok / odporność obrony (${defense.block} / ${defense.resistance}) różnią się od „${shield.name}” (${shield.block} / ${shield.resistance}).`);
  const [armor] = armors;
  if (defense && armor && armors.length === 1 && armor.protection !== defense.protection)
    details.push(`Pancerz z obrony (${defense.protection}) różni się od ochrony „${armor.name}” (${armor.protection}).`);
  if (offense && !offense.secondaryWeapon?.amount)
  {
    const offhand = card.maneuvers.find(maneuver => /w niewiodącej ręce/iu.test(maneuver.description ?? ""));
    if (offhand) details.push(`„${offhand.name}” odwołuje się do drugiej broni. W ofensywie brakuje jej puli.`);
  }

  if (offense && [offense.leadingWeapon, offense.secondaryWeapon, offense.damageBonus, offense.additionalDamageBonus].some(pool => pool?.bonus))
    details.push(`Wpisane obrażenia · ${formatCombatOffense(offense)}. Sprawdź uwzględnione premie przed dodaniem modyfikatorów.`);
  if (defense && (isUnarmed || unarmedEvidence.length || selectedHint === "unarmed"))
  {
    const martial = martialValue(card.attributes.martialArt);
    details.push(`Walka Wręcz ${martial} · zapisane parowanie ${defense.parry}. Sprawdź skład sumy${martialRank ? ` i rangę Defensywnej walki wręcz (${martialRank})` : ""}.`);
  }
  const manual = [...new Set(perks.filter(perk => manualPerks.has(perk.name)).map(perk => perk.name))];
  if (manual.length) details.push(`Sprawdź ręczne rozliczenie atutów · ${manual.join(", ")}.`);
  const undead = perks.find(perk => perk.name === "Nieumarły");
  if (undead)
  {
    const critical = undead.description?.match(/redukcja na krytyki (\d+)/iu)?.[1];
    if (critical && Number(critical) !== snapshot.criticalReduction)
      warnings.push(`Nieumarły · opis atutu podaje redukcję krytyków ${critical}, w tej walce wpisano ${snapshot.criticalReduction ?? 0}. Sprawdź odpowiednią wartość.`);
  }
  for (const profile of [offense, defense])
    if (profile?.description && /strzał raz na|flanking|uniki przeciw jednemu celowi/iu.test(profile.description))
      warnings.push(`Profil „${profile.name || "bez nazwy"}” ma opis warunkowy. Lab używa zapisanych wartości.`);

  return { warnings, details, suggestions, shieldManeuvers, showShieldChoice, showHeavyArmorChoice };
}
