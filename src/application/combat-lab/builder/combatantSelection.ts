/**
 * A picked combatant for a simulation: which character, how it attacks, and
 * which of its buff profiles are active FOR THIS RUN (per-simulation buffs,
 * point 6 — independent of what's toggled on the saved character).
 */

import type { BalanceBonus } from "@/domain/combat-lab/engine/balance";
import type { AdvancedShotProfile } from "@/domain/combat-lab/engine/advancedShots";
import type { Character } from "@/domain/characters/Character";
import type { CombatantSnapshot, AttackKind, SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { selectDefaultOffense, toCombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { passiveModeEffects, stateStanceExclusion } from "@/domain/combat-lab/engine/roundModes";
import { incompatibleStances } from "@/domain/combat-lab/engine/stanceManeuvers";
import { modeOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import type { PowerSpecification } from "@/domain/characters/combat/Power";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { ulid } from "ulid";

export type CombatantSelection =
{
  characterId: string;
  characterName: string;
  attackKind: AttackKind;
  /** Shield declared for this simulation. Undefined means no declaration. */
  usesShield?: boolean;
  /** Heavy armor worn for this simulation. */
  usesHeavyArmor?: boolean;
  criticalReduction?: number;
  balanceBonusOverride?: BalanceBonus;
  /** Which offense profile to lead with (defaults to the character's default). */
  offenseId?: string;
  /** Die choices are tied to the selected physical ranged profile. */
  assassinDice?: { offenseId: string; profile: NonNullable<CombatantSnapshot["assassinDice"]> };
  advancedShots?: { offenseId: string; profile: AdvancedShotProfile };
  focusOffenseId?: string;
  /** Claws declared for this melee offense in the simulation. */
  clawsOffenseId?: string;
  /** Unarmed combat declared for this melee offense in the simulation. */
  unarmedOffenseId?: string;
  addMartialParry?: boolean;
  addMartialDamage?: boolean;
  defensiveMartialMissing?: boolean;
  /** Die category preferred by the selected armed melee profile against an unarmed foe. */
  unarmedAdvantage?: "weapon" | "damage";
  /** Damage pool chosen for Diabelska Kaźń on this physical profile. */
  devilPool?: { offenseId: string; pool: NonNullable<CombatantSnapshot["devilPool"]> };
  /** Hand chosen for Knightly Move, tied to the selected melee offense. */
  deflectedWeapon?: { offenseId: string; weapon: NonNullable<CombatantSnapshot["deflectedWeapon"]> };
  knightWeapon?: { offenseId: string; weapon: NonNullable<CombatantSnapshot["knightWeapon"]> };
  /** Glove declaration and chosen trait for the selected duel profiles. */
  gloveGuard?: { offenseId?: string; defenseId?: string; attackKind: AttackKind; trait: NonNullable<CombatantSnapshot["gloveGuard"]> };
  /** Which defense profile to guard with (defaults to the character's default). */
  defenseId?: string;
  /** Buff-profile ids active for this simulation (overrides the character's own). */
  activeBuffProfileIds: string[];
  /** Ad-hoc, simulation-only buff profiles layered on top. */
  extraBuffProfiles: BuffProfile[];
  /** Starting essence pool for this run. */
  startingResources?: { essence?: number };
  /** PowerSpecifications (by id) loaded separately, needed to resolve castable spells. */
  powerSpecifications?: Record<string, PowerSpecification>;
  /** Which PowerOffense (index) each power uses for its spells (defaults to 0). */
  spellOffenseSelection?: Record<string, number>;
  /** Starting stance/state for this run (chosen from the library in the picker). */
  stance?: SnapshotMode;
  /** Additional stance offered when Perfekcja activates. */
  perfectionStance?: SnapshotMode;
  /**
   * Stances the fighter may declare at round start. Without a repertoire
   * there is no change to offer.
   */
  stanceRepertoire?: SnapshotMode[];
  state?: SnapshotMode;
};

function uniqueDirectAbilities<T extends { id: string }>(abilities: T[], linkedIds: readonly string[] | undefined): T[]
{
  if (!linkedIds) return abilities;
  // A database join may return a different order each time. Resolve ties in card order,
  // as in the offline roster. A saved duel already contains its ordered snapshot.
  const resolved = new Map<string, T>();
  for (const ability of abilities)
    if (!resolved.has(ability.id)) resolved.set(ability.id, ability);

  const direct: T[] = [];
  for (const id of new Set(linkedIds))
  {
    const ability = resolved.get(id);
    if (ability) direct.push(ability);
  }
  return direct;
}

/** The duel can use each resolved direct rank once. Keep the editor's projection intact. */
export function duelCardAbilities(character: Character): Character
{
  const { duelMembership, membershipSnapshot } = character;
  if (!duelMembership || !membershipSnapshot) return character;
  return {
    ...character,
    maneuvers: uniqueDirectAbilities(character.maneuvers, duelMembership.maneuvers && membershipSnapshot.maneuversIds),
    perks: uniqueDirectAbilities(character.perks, duelMembership.perks && membershipSnapshot.perksIds),
    stances: uniqueDirectAbilities(character.stances, duelMembership.stances && membershipSnapshot.stancesIds),
    states: uniqueDirectAbilities(character.states, duelMembership.states && membershipSnapshot.statesIds),
  };
}

export function createSelection(characterId: string, characterName: string): CombatantSelection
{
  return { characterId, characterName, attackKind: "melee", activeBuffProfileIds: [], extraBuffProfiles: [] };
}

export function validPerfectionPrimary(primary?: SnapshotMode, state?: SnapshotMode): primary is SnapshotMode
{
  return !!primary && primary.review?.support !== "manual" && !modeOmission(primary) &&
    !stateStanceExclusion(primary, state) && (!state || !passiveModeEffects(state).some(effect =>
      effect.type === "forbidAction" && (effect.action === "stanceChange" || effect.action === "maneuvers")));
}

export function validPerfectionStance(mode?: SnapshotMode, primary?: SnapshotMode, state?: SnapshotMode): mode is SnapshotMode
{
  if (!mode || !validPerfectionPrimary(primary, state) || incompatibleStances(primary, mode) || stateStanceExclusion(mode, state)) return false;
  return mode.warlordGrades?.includes(mode.baseGrade) === true ||
    (mode.review?.support !== "manual" && !modeOmission(mode));
}

/**
 * Build the engine snapshot for a selection from its loaded character. When the
 * selection picks a specific offense/defense, we override the snapshot's default
 * ids so the engine's `selectDefault*` naturally leads with the chosen profile —
 * no change to the hot loop.
 */
export function buildSnapshotFromSelection(character: Character, selection: CombatantSelection): CombatantSnapshot
{
  const sameCharacter = selection.characterId === character.id;
  const offense = character.offenses.find(profile => profile.id === selection.offenseId) ?? selectDefaultOffense(character);
  const advancedShots = selection.advancedShots;
  const knightWeapon = selection.knightWeapon?.offenseId === selection.offenseId ? selection.knightWeapon?.weapon : undefined;
  const glove = selection.gloveGuard;
  const gloveGuard = sameCharacter && glove?.attackKind === selection.attackKind &&
    glove.offenseId === selection.offenseId && glove.defenseId === selection.defenseId ? glove.trait : undefined;
  const snapshot = toCombatantSnapshot(duelCardAbilities(character), {
    attackKind: selection.attackKind,
    offenseId: selection.offenseId,
    assassinDice: sameCharacter && selection.assassinDice?.offenseId === offense?.id ? selection.assassinDice?.profile : undefined,
    advancedShots: sameCharacter && advancedShots?.offenseId === offense?.id ? advancedShots?.profile : undefined,
    focusOffenseId: sameCharacter ? selection.focusOffenseId : undefined,
    clawsOffenseId: sameCharacter ? selection.clawsOffenseId : undefined,
    unarmedOffenseId: sameCharacter ? selection.unarmedOffenseId : undefined,
    addMartialParry: sameCharacter ? selection.addMartialParry : undefined,
    addMartialDamage: sameCharacter ? selection.addMartialDamage : undefined,
    defensiveMartialMissing: sameCharacter ? selection.defensiveMartialMissing : undefined,
    unarmedAdvantage: sameCharacter ? selection.unarmedAdvantage : undefined,
    devilPool: sameCharacter && selection.devilPool?.offenseId === selection.offenseId ? selection.devilPool?.pool : undefined,
    deflectedWeapon: sameCharacter && selection.deflectedWeapon?.offenseId === selection.offenseId ? selection.deflectedWeapon?.weapon : undefined,
    knightWeapon: sameCharacter ? knightWeapon : undefined,
    gloveGuard,
    usesShield: selection.usesShield,
    usesHeavyArmor: sameCharacter ? selection.usesHeavyArmor : undefined,
    criticalReduction: selection.criticalReduction,
    balanceBonusOverride: sameCharacter ? selection.balanceBonusOverride : undefined,
    overrideActiveBuffProfileIds: selection.activeBuffProfileIds,
    extraBuffProfiles: selection.extraBuffProfiles,
    startingResources: selection.startingResources,
    powerSpecifications: selection.powerSpecifications,
    spellOffenseSelection: selection.spellOffenseSelection,
    stance: selection.stance,
    perfectionStance: sameCharacter && validPerfectionStance(selection.perfectionStance, selection.stance, selection.state)
      && selection.perfectionStance.review?.support !== "manual"
      ? selection.perfectionStance : undefined,
    // Ordinary starting stances remain reachable after a switch. Warlord
    // declarations use independently selected re-entry variants.
    stanceOptions: selection.stanceRepertoire && selection.stanceRepertoire.length > 0
      ? [...(selection.stance && !selection.stance.warlordGrades ? [selection.stance] : []), ...selection.stanceRepertoire]
      : undefined,
    state: selection.state,
  });

  return {
    ...snapshot,
    defaultDefenseId: selection.defenseId && snapshot.defenses.some(d => d.id === selection.defenseId)
      ? selection.defenseId
      : snapshot.defaultDefenseId,
  };
}

/**
 * Ad-hoc temporary buff kinds offered in the picker. Only fields that actually
 * affect the engine are exposed: offense (damage / dice / crit), defense layers,
 * and precyzja/refleks (ranged to-hit). Characteristics are omitted because the
 * snapshot's offense is pre-baked and wouldn't change from them.
 */
export type TempBuffKind =
  | "damage" | "diceGrade" | "critPower"
  | "block" | "parry" | "dodge" | "protection" | "resistance" | "immunity"
  | "precision" | "reflex";

export const TEMP_BUFF_LABELS: Record<TempBuffKind, string> = {
  damage: "Obrażenia",
  diceGrade: "Ranga kości broni",
  critPower: "Siła krytyka",
  block: "Blokowanie",
  parry: "Parowanie",
  dodge: "Unik",
  protection: "Pancerz",
  resistance: "Odporność",
  immunity: "Niewrażliwość",
  precision: "Precyzja",
  reflex: "Refleks",
};

/** Build a one-field temporary buff profile with a readable name. */
export function createTempBuff(kind: TempBuffKind, value: number): BuffProfile
{
  const base = structuredClone(createDefaultBuffProfile()) as BuffProfile;
  const profile: BuffProfile = { ...base, id: ulid(), name: `${TEMP_BUFF_LABELS[kind]} ${value >= 0 ? "+" : ""}${value}` };

  switch (kind)
  {
    case "damage": profile.offense.damageBonus.bonus = value; break;
    case "diceGrade": profile.offense.leadingWeapon.grade = value; break;
    case "critPower": profile.offense.leadingWeapon.criticalPower = value; break;
    case "block": profile.defense.block = value; break;
    case "parry": profile.defense.parry = value; break;
    case "dodge": profile.defense.dodge = value; break;
    case "protection": profile.defense.protection = value; break;
    case "resistance": profile.defense.resistance = value; break;
    case "immunity": profile.defense.immunity = value; break;
    case "precision": profile.attributes.precision.value = value; break;
    case "reflex": profile.attributes.reflex.value = value; break;
  }
  return profile;
}
