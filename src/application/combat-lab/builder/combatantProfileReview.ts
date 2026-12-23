import type { Character } from "@/domain/characters/Character";
import { canFocusOffense } from "@/domain/characters/combat/warriorPerks";
import { toOffenseString } from "@/domain/characters/combat/Offense";
import { formatCombatOffense } from "@/application/common/combat/CombatProfileBreakdown";
import { selectDefaultDefense, selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { defensiveMartialRank, isUnarmedAttack, martialValue } from "@/domain/combat-lab/engine/unarmed";
import { STEEL_PROTECTION_COST } from "@/domain/combat-lab/engine/warriorTactics";
import type { CombatantSelection } from "./combatantSelection";
import {
  conditionalProfileDescriptions, missingOffHandManeuvers, profileAttackKind, sameWeaponPool, selectedAttackChoices, shieldDefenseChoice,
  type ProfileAttackKind,
} from "./combatantProfileChoices";

const manualPerks = new Set([
  "Potężne Uderzenie", "Napiętnowane Mięśnie", "Odpowiednia Dźwignia", "Doświadczony Walczak",
  "Profesjonalizm", "Sztuka Walki", "Zwodnicza Technika", "Wyrobiony Instynkt", "Nieumarły",
]);

type ProfileSuggestion = { kind: ProfileAttackKind; offenseId: string; offenseName: string };

export type CombatantProfileReview = {
  warnings: string[];
  details: string[];
  suggestions: ProfileSuggestion[];
  shieldManeuvers: string[];
  showShieldChoice: boolean;
  showHeavyArmorChoice: boolean;
};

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
  const attackChoices = selectedAttackChoices(card, snapshot);
  const isUnarmed = isUnarmedAttack(snapshot);
  const selectedKind = isUnarmed ? "unarmed" : snapshot.attackKind;
  const selectedHint = offense && profileAttackKind(offense.name);
  for (const { kind, evidence, offense: candidate } of attackChoices)
  {
    if (kind === selectedKind || !evidence.length) continue;
    const label = kind === "rangedPhysical" ? "fizyczny strzał" : "atak bez broni";
    const shownEvidence = evidence.slice(0, 3).join(", ");
    warnings.push(selectedHint === kind
      ? `Nazwa wybranej ofensywy wskazuje na ${label}. Sprawdź deklarację ataku.`
      : `Karta wskazuje na możliwy ${label} (${shownEvidence}). Wybierz wariant do tej walki.`);
    if (candidate) suggestions.push({ kind, offenseId: candidate.id, offenseName: candidate.name });
  }

  const shieldChoice = shieldDefenseChoice(card, snapshot);
  if (shieldChoice && snapshot.usesShield === undefined)
    details.push(`Wybrana obrona i powiązana tarcza wskazują na użycie tarczy · ${shieldChoice.evidence.join(", ")}.`);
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
  for (const maneuver of missingOffHandManeuvers(card, offense))
    details.push(`„${maneuver}” odwołuje się do drugiej broni. W ofensywie brakuje jej puli.`);

  if (offense && [offense.leadingWeapon, offense.secondaryWeapon, offense.damageBonus, offense.additionalDamageBonus].some(pool => pool?.bonus))
    details.push(`Wpisane obrażenia · ${formatCombatOffense(offense)}. Sprawdź uwzględnione premie przed dodaniem modyfikatorów.`);
  if (defense && (isUnarmed || attackChoices.some(choice => choice.kind === "unarmed" && choice.evidence.length > 0)))
  {
    const martial = martialValue(card.attributes.martialArt);
    details.push(`Walka Wręcz ${martial} · zapisane parowanie ${defense.parry}. Sprawdź skład sumy${martialRank ? ` i rangę Defensywnej walki wręcz (${martialRank})` : ""}.`);
  }
  const manual = [...new Set(perks.filter(perk => manualPerks.has(perk.name)).map(perk => perk.name))];
  if (manual.length) details.push(`Sprawdź ręczne rozliczenie atutów · ${manual.join(", ")}.`);
  if (perks.some(perk => perk.name === "Czyrakownik"))
    warnings.push("Czyrakownik · symulacja nie dolicza obrażeń za utracone PŻ. Rozlicz premię ręcznie.");
  const undead = perks.find(perk => perk.name === "Nieumarły");
  if (undead)
  {
    const critical = undead.description?.match(/redukcja na krytyki (\d+)/iu)?.[1];
    if (critical && Number(critical) !== snapshot.criticalReduction)
      warnings.push(`Nieumarły · opis atutu podaje redukcję krytyków ${critical}, w tej walce wpisano ${snapshot.criticalReduction ?? 0}. Sprawdź odpowiednią wartość.`);
  }
  if (snapshot.reloadAfterShot)
    details.push("Po strzale, także niecelnym, na następnej własnej turze nie można wykonać fizycznego strzału. Obrona działa normalnie.");
  for (const profile of [snapshot.reloadAfterShot ? undefined : offense, defense])
    if (profile && conditionalProfileDescriptions(profile).length)
      warnings.push(`Profil „${profile.name || "bez nazwy"}” ma opis warunkowy. Lab używa zapisanych wartości.`);

  return { warnings, details, suggestions, shieldManeuvers, showShieldChoice, showHeavyArmorChoice };
}
