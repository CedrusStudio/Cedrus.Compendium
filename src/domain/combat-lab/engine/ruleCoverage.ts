import { prepareStanceAccumulation } from "../effects/warriorModes";
import { incompatibleStances } from "./stanceManeuvers";
import { stateStanceExclusion } from "./roundModes";
import { canUseAssassinAttack, isAssassinAttack } from "./assassinDice";
import { prepareDuelManeuver } from "./duelRules";
import { prepareBestiaryManeuver } from "./bestiaryRules";
import { selectDevilDamageDie } from "./bestiaryDamage";
import { adrenalineBonus } from "./bestiaryTraits";
import { effectiveOffense } from "./buffs";
import { prepareRestoredManeuver } from "./restoredManeuvers";
import { DEVIL_AEGIS_COST } from "./restoredRules";
import { createRuntime } from "./CombatState";
import { canChooseSureBlow } from "./sureBlow";
import { flattenEffects, type Effect } from "../effects/Effect";
import { canApplyStatEffect, statEffectToProfile } from "../effects/statBuff";
import { isUnarmedAttack, martialValue } from "./unarmed";
import { STEEL_PROTECTION_COST, chooseWeapon } from "./warriorTactics";
import { selectDefaultDefense, selectDefaultOffense } from "./CombatantSnapshot";
import { isAttributeBlow } from "./attributeBlows";
import { warriorMeleeProfile, isWarriorMelee } from "./warriorMeleeOffense";
import { isPhysicalTrickContest, canUseDuelContest, duelContestProfile, isDuelContest } from "./duelContestRules";
import { isWarriorShot } from "./warriorShots";
import { canUseAdvancedShot, isAdvancedShot } from "./advancedShots";
import { prepareWarriorManeuver } from "./warriorManeuvers";
import { prepareClaws } from "./graspingClaws";
import { reviewLegacyDamage } from "./legacyManeuverDamage";
import { hasForcedTest } from "./opponentMemory";
import { reviewComplexRule, type RuleNote } from "@/domain/characters/combat/complexRules";
import type { Offense } from "@/domain/characters/combat/Offense";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { CombatantSnapshot, SnapshotMode } from "./CombatantSnapshot";

/** Keep the source in the character editor. Quarantine incomplete projections in the duel only. */
export function duelManeuver(maneuver: ManeuverDefinition, claws = false, catalogOnly = false): ManeuverDefinition
{
  const duel = !catalogOnly && prepareDuelManeuver(maneuver);
  if (duel) return duel;
  const review = reviewComplexRule("Maneuver", maneuver);
  if (review?.support !== "manual")
  {
    const bestiary = !catalogOnly && prepareBestiaryManeuver(maneuver);
    if (bestiary) return bestiary;
    const restored = !catalogOnly && prepareRestoredManeuver(maneuver);
    if (restored) return restored;
    const prepared = prepareClaws(reviewLegacyDamage(maneuver), claws);
    return prepareStanceAccumulation(prepareWarriorManeuver(prepared, catalogOnly));
  }
  const explicitReason = maneuver.simulatable === false && !maneuver.effects.length
    ? maneuver.unsupportedReason?.trim() : undefined;
  return { ...maneuver, effects: [], simulatable: false, unsupportedReason: explicitReason || review.reason };
}

/** Coverage can check for a source of damage dice before a strategy chooses when to use it. */
function canGainDevilDamageDie(snapshot: CombatantSnapshot, offense: Offense): boolean
{
  function canGrantDie(effects: Effect[]): boolean
  {
    return flattenEffects(effects, effect => effect.type !== "chance" || effect.chance > 0).some(effect => {
      const profile = effect.type === "buff"
        ? snapshot.buffProfiles.find(profile => profile.id === effect.profile.profileId)
        : effect.type === "stat" && effect.mode === "self" && canApplyStatEffect(effect, snapshot.usesShield)
          ? statEffectToProfile(effect) : undefined;
      return profile !== undefined && !!selectDevilDamageDie(effectiveOffense(offense, [profile]), snapshot.devilPool);
    });
  }

  if (snapshot.maneuvers.some(maneuver => maneuver.simulatable !== false && canGrantDie(maneuver.effects))) return true;
  const second = snapshot.maneuvers.some(maneuver => maneuver.warrior === "perfection" && maneuver.simulatable !== false)
    ? snapshot.perfectionStance : undefined;
  return [snapshot.stance, second, snapshot.state, ...(snapshot.stanceOptions ?? [])].some(mode =>
    mode !== undefined && mode.review?.support !== "manual" && Object.values(mode.variantsByGrade).some(canGrantDie));
}

export function maneuverOmission(maneuver: ManeuverDefinition, snapshot?: CombatantSnapshot, opponent?: CombatantSnapshot): string | undefined
{
  if (maneuver.simulatable === false)
    return maneuver.unsupportedReason || "Manewr oznaczony jako nieobsługiwany.";
  if (maneuver.warrior === "adrenaline" || maneuver.warrior === "antiCleave" || maneuver.warrior === "bansheeCry") return;
  if (maneuver.warrior === "perfection")
  {
    if (!snapshot) return;
    if (!snapshot.stance || !snapshot.perfectionStance || snapshot.stance.name === snapshot.perfectionStance.name)
      return "Perfekcja wymaga dwóch różnych postaw. Wybierz główną i dodatkową postawę.";
    if (incompatibleStances(snapshot.stance, snapshot.perfectionStance) ||
      [snapshot.stance, snapshot.perfectionStance].some(mode => stateStanceExclusion(mode, snapshot.state)))
      return "Wybrane postawy wykluczają się lub jedna z nich jest zakazana przez stan.";
    if ([snapshot.stance, snapshot.perfectionStance].some(mode => mode.review?.support === "manual" || modeOmission(mode)))
      return "Perfekcja wymaga dwóch obsługiwanych postaw. Sprawdź rangi i warianty.";
    return;
  }
  if (maneuver.warrior === "flash")
    return snapshot && !snapshot.stance && !snapshot.stanceOptions?.length ? "Przebłysk wymaga aktywnej postawy." : undefined;
  if (maneuver.warrior === "dissonanceShot" && snapshot && snapshot.attackKind !== "rangedPhysical")
    return "Strzał Dysonansu wymaga fizycznego strzału.";
  if (maneuver.warrior === "gloveGuard")
    return snapshot && !snapshot.gloveGuard
      ? "Chwyt:Blokada wymaga rękawicy na drugiej ręce. Wybierz Siłę lub Zręczność." : undefined;
  if (snapshot && maneuver.warrior === "devilPunishment")
  {
    const offense = selectDefaultOffense(snapshot);
    if (!offense || (!selectDevilDamageDie(offense, snapshot.devilPool) && !canGainDevilDamageDie(snapshot, offense)))
      return "Diabelska Kaźń wymaga kości obrażeń w wybranej puli profilu.";
  }
  if (snapshot && maneuver.warrior === "rend" && snapshot.attackKind !== "melee")
    return "Roztarcie wymaga ciosu wręcz.";
  if (maneuver.warrior === "suddenCover")
  {
    if (snapshot && snapshot.usesShield !== true)
      return "Nagła Zasłona wymaga używanej tarczy. Aby ją włączyć, wybierz „Używa tarczy”.";
    return;
  }
  if (maneuver.warrior === "devilAegis")
  {
    if (!snapshot || (snapshot.startingResources?.essence ?? 0) >= DEVIL_AEGIS_COST) return;
    const canGainEssence = snapshot.maneuvers.some(other => other.simulatable !== false &&
      flattenEffects(other.effects).some(e => e.type === "resource" && e.resource === "essence" && e.delta > 0));
    if (!canGainEssence) return `Diabelska Egida wymaga ${DEVIL_AEGIS_COST} esencji. Ustaw startową esencję we wspólnej puli z czarami.`;
    return;
  }
  if (maneuver.warrior === "nimbleFeint" || maneuver.warrior === "survivalInstinct" ||
    maneuver.warrior === "strikeDeflection" || maneuver.warrior === "antiZeal") return;
  if (maneuver.warrior === "falseFeint" || maneuver.warrior === "sixthSense") return;
  if (maneuver.warrior === "boxerGuard" || maneuver.warrior === "vampireBarrier" || maneuver.warrior === "wingSpread") return;
  if (maneuver.warrior === "steelClad")
    return snapshot && snapshot.usesHeavyArmor !== true
      ? `Zakuty W Stal wymaga założonej ciężkiej zbroi i ${STEEL_PROTECTION_COST} niewydanych punktów ochrony pancerza.` : undefined;
  if (snapshot && (maneuver.warrior === "shieldAttack" || maneuver.warrior === "tailTuck") && snapshot.usesShield !== true)
    return `${maneuver.name} wymaga używanej tarczy. Aby włączyć manewr, wybierz „Używa tarczy”.`;
  if (snapshot && maneuver.warrior === "shieldAttack" && snapshot.attackKind !== "melee")
    return "Atak Tarczą wymaga ciosu wręcz.";
  if (snapshot && (maneuver.warrior === "knightlyMove" || maneuver.warrior === "chessSwap"))
  {
    const offense = selectDefaultOffense(snapshot);
    if (snapshot.attackKind !== "melee" || isUnarmedAttack(snapshot) || !offense || !chooseWeapon(offense))
      return maneuver.name + " wymaga ciosu wręcz z kością broni.";
  }
  if (maneuver.warrior === "cunningMove" || maneuver.warrior === "powerParry" || maneuver.warrior === "awareness" || maneuver.warrior === "elusiveness") return;
  if (snapshot && isAttributeBlow(maneuver.warrior) && snapshot.attackKind !== "melee")
    return "Ten manewr wymaga ciosu wręcz.";
  if (snapshot && maneuver.warrior === "professionalStrike" && !isUnarmedAttack(snapshot))
    return "Cios Zawodowca wymaga walki bez broni.";
  if (snapshot && isWarriorMelee(maneuver.warrior) && !warriorMeleeProfile(snapshot, maneuver.warrior))
    return "Manewr wymaga zgodnego profilu ataku w zwarciu.";
  if (snapshot && isAssassinAttack(maneuver.warrior))
  {
    const offense = selectDefaultOffense(snapshot);
    if (!offense || snapshot.attackKind === "rangedMagic") return "Manewr wymaga fizycznego profilu ataku.";
    if (!canUseAssassinAttack(offense, maneuver.warrior, snapshot.assassinDice))
    {
      if (maneuver.warrior === "throatCut") return "Podrzynanie wymaga kości broni i istniejącej widmowej kości obrażeń.";
      if (maneuver.warrior === "assassinMove") return "Ruch Skrytobójcy wymaga kości broni i niewidmowej kości obrażeń.";
      return "Manewr wymaga kości broni.";
    }
  }
  if (snapshot && isDuelContest(maneuver.warrior))
  {
    if (!duelContestProfile(snapshot, maneuver.warrior)) return isPhysicalTrickContest(maneuver.warrior)
      ? "Manewr wymaga fizycznego profilu ataku." : "Manewr wymaga zgodnego profilu ataku w zwarciu.";
    if (opponent && !canUseDuelContest(snapshot, maneuver.warrior, opponent))
      return "Manewr wymaga przeciwnika walczącego bez broni.";
  }
  if (snapshot && (maneuver.warrior === "sureShot" || maneuver.warrior === "steadyShot" || isWarriorShot(maneuver.warrior)) && snapshot.attackKind !== "rangedPhysical")
    return "Ten manewr wymaga fizycznego strzału.";
  if (snapshot && isAdvancedShot(maneuver.warrior) && !canUseAdvancedShot(snapshot, maneuver.warrior, maneuver.grade))
    return "Ten manewr wymaga profilu strzału i poprawnej kości dla swojej rangi.";
  if (snapshot && (maneuver.warrior === "feint" || maneuver.warrior === "trickKick" ||
    maneuver.warrior === "sureBlow" || maneuver.warrior === "cleave") && snapshot.attackKind !== "melee")
    return "Ten manewr wymaga ciosu wręcz.";
  if (snapshot && maneuver.warrior === "relentlessBlows" && !isUnarmedAttack(snapshot))
    return "Ustawiczne Ciosy wymagają walki bez broni po obu stronach.";
  if (snapshot && maneuver.warrior === "piercingStrike" && snapshot.attackKind !== "melee")
    return "Przebijające Uderzenie wymaga ciosu wręcz.";
  if (snapshot && maneuver.warrior && maneuver.warrior !== "guard" && maneuver.warrior !== "secretGuard"
    && (snapshot.attackKind === "rangedMagic" || !snapshot.offenses.length))
    return "Ten manewr wymaga fizycznego profilu ataku wręcz lub dystansowego.";
  if (!maneuver.effects.length && !maneuver.warrior) return "Brak zapisanych efektów. Manewr nie uczestniczy w symulacji.";
}

export function modeOmission(mode: SnapshotMode): string | undefined
{
  if (!mode.variantsByGrade[mode.baseGrade]?.length)
    return mode.review?.reason ?? "Brak efektu dla wybranej rangi. Lab nie wylicza jej wpływu.";
}

/** Preserve the note but never let a missing catalog rank displace a working stance.
 * This only runs when building a new snapshot, not when replaying a stored one. */
export function duelStanceOption(mode: SnapshotMode): SnapshotMode
{
  const reason = modeOmission(mode);
  if (!reason || mode.review?.support === "manual") return mode;
  return { ...mode, review: { area: mode.review?.area ?? "unmapped", support: "manual", reason } };
}

/** This is evidence for one frozen selection. Never infer support for an old run from today's catalog. */
export function ruleNotes(snapshot: CombatantSnapshot, opponent?: CombatantSnapshot): RuleNote[]
{
  const notes = (snapshot.eventNotes ?? []).map(note => {
    if (!opponent || note.area !== "opponent" || note.support === "manual") return note;
    const fencing = note.name === "Riposta";
    if (hasForcedTest(opponent, fencing ? "fencing" : "strength")) return note;
    return {
      ...note, support: "manual" as const,
      reason: `Wybrany przeciwnik nie ma zapisanego efektu wymuszającego test ${fencing ? "Fechtunku" : "Siły"}. W tym pojedynku nie da się ocenić atutu.`,
    };
  });
  for (const maneuver of snapshot.maneuvers)
  {
    const reason = maneuver.warrior === "relentlessBlows" && opponent && !isUnarmedAttack(opponent)
      ? "Ustawiczne Ciosy wymagają także przeciwnika walczącego bez broni."
      : maneuver.warrior === "nimbleFeint" && opponent && !isUnarmedAttack(opponent)
      ? "Zwinny Zwod działa tylko przeciw atakowi bez broni."
      : (maneuver.warrior === "antiZeal" || maneuver.warrior === "strikeDeflection") && opponent &&
        (opponent.attackKind === "rangedMagic" || !selectDefaultOffense(opponent))
      ? "Ta reakcja wymaga fizycznego ciosu lub strzału przeciwnika."
      : maneuver.warrior === "boxerGuard" && opponent && !isUnarmedAttack(opponent)
      ? "Garda Pięściarza wymaga ataku bez broni. Sprawdź deklarację przy profilu przeciwnika."
      : maneuverOmission(maneuver, snapshot, opponent);
    if (!reason && maneuver.warrior === "devilAegis" && (snapshot.startingResources?.essence ?? 0) < DEVIL_AEGIS_COST)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: `Diabelska Egida wymaga ${DEVIL_AEGIS_COST} esencji. Przed reakcją trzeba uzupełnić wspólną pulę z czarami.`,
      });
    if (!reason && maneuver.warrior === "devilPunishment")
    {
      const offense = selectDefaultOffense(snapshot);
      if (offense && !selectDevilDamageDie(offense, snapshot.devilPool))
        notes.push({
          name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
          reason: "Profil początkowy nie ma wymaganej kości obrażeń. Manewr jest dostępny, gdy efekt doda kość do odpowiedniej puli.",
        });
    }
    if (!reason && maneuver.warrior === "adrenaline" && adrenalineBonus(createRuntime(snapshot)) <= 0)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "Wytrwałość z premią musi być dodatnia w chwili deklaracji. Premia do testu się nie liczy.",
      });
    if (!reason && maneuver.warrior === "dissonanceShot" && opponent && !opponent.balance)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "Brak danych o Zachowaniu Równowagi celu. Lab przyjmuje k6 bez premii. Porównaj warianty z premią.",
      });
    if (!reason && maneuver.warrior === "sureBlow" && !canChooseSureBlow(createRuntime(snapshot), opponent && createRuntime(opponent)))
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "W profilu początkowym po odjęciach nie ma kości do wyboru. Pewny Cios wymaga co najmniej jednej w chwili deklaracji.",
      });
    if (!reason && maneuver.warrior === "sureShot" && snapshot.precision.grade <= 1)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "Pewny Strzał wymaga kości Precyzji powyżej k2 w chwili deklaracji.",
      });
    const trait = maneuver.warrior === "gatherStrength" ? "strength" : maneuver.warrior === "gloveGuard" ? snapshot.gloveGuard : undefined;
    if (!reason && trait && martialValue(snapshot.skills.characteristics[trait]) <= 0)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: trait === "strength" ? "Siła z premią musi być dodatnia." : "Zręczność z premią musi być dodatnia.",
      });
    if (!reason && maneuver.warrior === "cunningMove" && martialValue(snapshot.skills.attributes.artifice) <= 0)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "Szczwany Ruch wymaga dodatniego Fortelu z premią, bez modyfikatora testowego.",
      });
    if (!reason && maneuver.warrior === "boxerGuard" && martialValue(snapshot.skills.attributes.martialArt) <= 0)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "Garda Pięściarza wymaga dodatniej Walki Wręcz z premią w chwili reakcji. Premia do testu się nie liczy.",
      });
    if (!reason && maneuver.warrior === "steelClad" && (selectDefaultDefense(snapshot)?.protection ?? 0) < STEEL_PROTECTION_COST)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: `Profil ma za mało ochrony pancerza. Zakuty W Stal wymaga ${STEEL_PROTECTION_COST} niewydanych punktów w chwili reakcji. Inne redukcje się nie liczą.`,
      });
    if (!reason && maneuver.warrior === "preciseStrike" && maneuver.grade >= 3 &&
      snapshot.attackKind === "melee" && snapshot.followUpStrike)
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "doubles", support: "partial",
        reason: "Po przerzucie broni Lab nie przenosi wolnego przerzutu na nową kość z Ciosu za ciosem. Sprawdź ten przypadek ręcznie.",
      });
    if (!reason && (maneuver.warrior === "guard" || maneuver.warrior === "boxerGuard") && snapshot.maneuvers.some(other =>
      other.simulatable !== false && flattenEffects(other.effects).some(effect => effect.type === "damage")))
      notes.push({
        name: maneuver.name, grade: maneuver.grade, area: "cost", support: "partial",
        reason: "Lab odejmuje koszt Gardy od ataku bronią. Sprawdź kolejność ręcznie, jeśli wcześniej wystąpi samodzielny atak manewrem.",
      });
    if (!reason) continue;
    notes.push({
      name: maneuver.name, grade: maneuver.grade, support: "manual", reason,
      area: maneuver.warrior === "sweepingStrike" ? "group" : maneuver.warrior === "suddenCover" ? "cover"
        : reviewComplexRule("Maneuver", maneuver)?.area ?? "unmapped",
    });
  }
  for (const mode of [snapshot.stance, snapshot.perfectionStance, snapshot.state, ...(snapshot.stanceOptions ?? [])])
  {
    if (!mode) continue;
    const review = mode.review;
    const reason = modeOmission(mode) ?? (snapshot.usesShield !== false &&
      mode.variantsByGrade[mode.baseGrade]?.every(effect => effect.type === "stat" && effect.requiresNoShield)
      ? "Wymaga jawnej deklaracji walki bez tarczy. Bez niej Lab pomija premię i karę." : undefined);
    if (!reason && !review) continue;
    if (notes.some(note => note.name === mode.name && note.grade === mode.baseGrade && note.reason === (reason ?? review?.reason))) continue;
    notes.push({
      name: mode.name, grade: mode.baseGrade, area: review?.area ?? "unmapped",
      support: reason ? "manual" : review!.support, reason: reason ?? review!.reason,
    });
  }
  return notes;
}
