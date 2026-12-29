/**
 * A flattened, simulation-ready copy of a character. Ordinary modifiers
 * are baked in up-front. The engine owns both mode slots. Health is
 * pre-computed, and maneuvers are resolved to `ManeuverDefinition`s so the
 * engine never has to touch the rich `Character` graph during the hot loop.
 *
 * Layering note (refinement of the plan): the snapshot is built from a pure
 * `Character`, NOT from `createDuplicatedCharacter` (which lives in the
 * application layer, `bestiary/battle/BattleCombatants.ts`). Importing that into
 * the domain would invert the dependency direction. The application-layer picker
 * is free to pass an already-duplicated character in.
 */

import { readEventPerks, type EventPerks, type RuleNote } from "@/domain/characters/combat/complexRules";
import type { WarlordChoice } from "@/domain/characters/combat/warlord";
import { defensiveMartialRank, unarmedBaseDice, withoutBaseDamageDice } from "./unarmed";
import { balanceForDuel, type BalanceBonus, type BalanceRoll } from "./balance";
import { isAdvancedShot } from "./advancedShots";
import { usesClaws } from "./graspingClaws";
import { duelManeuver, duelStanceOption } from "./ruleCoverage";
import { canFocusOffense, readWarriorPerks, withWeaponFocus, type FocusContribution, type WarriorPerks } from "@/domain/characters/combat/warriorPerks";
import type { Character } from "@/domain/characters/Character";
import type { Defense } from "@/domain/characters/combat/Defense";
import type { Offense, WeaponSlot } from "@/domain/characters/combat/Offense";
import type { Statistic } from "@/domain/characters/statistics/Statistic";
import type { Attributes } from "@/domain/characters/statistics/Attributes";
import type { Characteristics } from "@/domain/characters/statistics/Characteristics";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import { applyActiveBuffProfile, applyBuffProfiles } from "@/domain/characters/buffs/applyBuffProfile";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { PowerSpecification } from "@/domain/characters/combat/Power";
import type { CastTime } from "@/domain/characters/Castable";
import { calculateSpellCost } from "@/domain/characters/combat/SpellCost";
import { calculateTotalHealthForCharacter } from "@/domain/characters/combat/Health";

/**
 * How a combatant's basic attack works:
 * - "melee"         → zwarcie, no to-hit roll, "zwyczajne" damage.
 * - "rangedPhysical" → łuk/kusza: precyzja to-hit test, "bezpośrednie" damage.
 * - "rangedMagic"    → magia dystansowa: precyzja to-hit test, "blokowane" damage.
 */
export type AttackKind = "melee" | "rangedPhysical" | "rangedMagic";

/**
 * A castable spell resolved to a combat action: its damage offense (from the
 * Power's PowerSpecification) plus the essence cost. Cast as a ranged-magic
 * attack ("blokowane") that costs essence (see magic-attacks plan).
 */
export type SnapshotSpell =
{
  id: string;
  name: string;
  offense: Offense;
  costEssence: number;
  castTime: CastTime;
  cooldown?: number;
};

/**
 * An active stance/state resolved for the simulation: its name, the starting
 * grade, and the rank family (effects per grade) so a rank-up can swap to the
 * grade+1 variant. Ongoing effects apply before either turn, other effects on the
 * wearer's turn. Built by the app layer from the loaded stance library.
 */
export type SnapshotMode =
{
  name: string;
  baseGrade: number;
  variantsByGrade: Record<number, Effect[]>;
  review?: Pick<RuleNote, "area" | "support" | "reason">;
  warlordChoice?: WarlordChoice;
  warlordGrades?: number[];
  /**
   * Library tags of this mode. Carried into the simulation only so tag bans can
   * see them — Amok forbids „defensywne" stances, and the tag is the library's
   * own classification rather than anything the engine invents.
   */
  tags?: string[];
};

type WarriorEquipment = {
  assassinDice?: import("./assassinPreferences").AssassinPreferences;
  /** Choices for the selected bow or crossbow profile. */
  advancedShots?: import("./advancedShots").AdvancedShotProfile;
  usesHeavyArmor?: boolean;
  unarmedOffenseId?: string;
  addMartialParry?: boolean;
  addMartialDamage?: boolean;
  defensiveMartialMissing?: boolean;
  unarmedAdvantage?: "weapon" | "damage";
  knightWeapon?: WeaponSlot;
  deflectedWeapon?: WeaponSlot;
  /** Explicit offhand glove declaration and choice for Chwyt:Blokada. */
  gloveGuard?: import("./bestiaryRounds").GloveGuardTrait;
  devilPool?: import("./bestiaryDamage").DevilDamagePool;
};

export type CombatantSnapshot = WarriorEquipment & EventPerks &
{
  eventNotes?: RuleNote[];
  /** One full own turn between shots, tied to the selected physical offense. */
  reloadAfterShot?: true;
  /** Participant key. For repeated cards sourceCharacterId preserves the original key. */
  id: string;
  sourceCharacterId?: string;
  name: string;
  /** Full health pool at the start of the fight. */
  maxHp: number;
  /** Separate absorb pool consumed before hp (Health.barrier). */
  barrier: number;
  /** Own turns that may finish at nonpositive HP before incapacitation. */
  lethalRounds: number;
  /** Inclusive survival margin below zero, subject to Determination. */
  lethalHealth: number;
  /** Critical-only reduction for this scenario, applied once to a hit. */
  criticalReduction?: number;
  defenses: Defense[];
  defaultDefenseId?: string;
  offenses: Offense[];
  defaultOffenseId?: string;
  /** Identifies the declared profile. Its dice are counted when the blow lands. */
  clawsOffenseId?: string;
  /** Informational: the numbers are already baked into the snapshot. */
  warriorPerks?: WarriorPerks & { focusOffenseId?: string };
  maneuvers: ManeuverDefinition[];
  /** Castable damage spells resolved to combat actions (empty if none / no specs loaded). */
  spells: SnapshotSpell[];
  /** Initial stance. Ongoing bonuses are resolved at round start. */
  stance?: SnapshotMode;
  /** Reserved entry for Perfekcja. Inactive until the maneuver is declared. */
  perfectionStance?: SnapshotMode;
  /**
   * Stances this fighter may switch INTO mid-fight (the starting one included,
   * harmlessly — `availableStanceChanges` filters out whatever is active). Without a repertoire
   * there is simply nothing to change to, which is the default.
   */
  stanceOptions?: SnapshotMode[];
  /** Shield in use for this scenario. Omitted means unknown, including legacy snapshots. */
  usesShield?: boolean;
  /** Active state for this run (independent slot from the stance). */
  state?: SnapshotMode;
  initiative: Statistic;
  /** Attack test stat (precyzja) for ranged attacks. */
  precision: Statistic;
  /** Defensive stat used as ranged to-hit ST (refleks). */
  reflex: Statistic;
  defensiveMartialRank?: number;
  balance?: BalanceRoll;
  balanceVariant?: true;
  unarmedDamageDiceOmitted?: number;
  /** Character's authored Fortel value before active profiles, used by Sztuka Zabijania. */
  baseArtifice?: number;
  /**
   * Raw attributes + characteristics (post-buff) for contested tests (T2c).
   * `precision`/`initiative`/`reflex` above are duplicated here for convenience;
   * this is the full set a test pool (e.g. "fechtunek + walka wręcz") reads from.
   */
  skills: { attributes: Attributes; characteristics: Characteristics };
  /** Static positional context (set by the Scenario) read by `when` conditions. */
  positional?: { airborne?: boolean; charging?: boolean };
  /** Starting essence pool for this simulation — a per-sim parameter, not
   * derived from the sheet. Consumed by `resource` effects and the
   * `hasResource` condition. Defaults to 0. */
  startingResources?: { essence?: number };
  attackKind: AttackKind;
  /**
   * The character's buff-profile library — referenced by `buff`/`debuff`
   * effects (by id) so the engine can apply them at runtime. These are NOT
   * pre-applied; only profiles a maneuver activates take effect (see
   * applyEffect + ActiveBuff).
   */
  buffProfiles: BuffProfile[];
};

export type SnapshotOptions = WarriorEquipment &
{
  balanceBonusOverride?: BalanceBonus;
  /**
   * Override the maneuver definitions (with authored `effects`). If omitted,
   * the character's maneuvers are lifted with their authored effects.
   * Entries without an executable effect remain visible in coverage reports.
   */
  maneuverDefinitions?: ManeuverDefinition[];
  /** Basic-attack mode. Defaults to "melee". */
  attackKind?: AttackKind;
  offenseId?: string;
  /** Explicit comparison for one saved offense, never inferred from its bonuses. */
  focusOffenseId?: string;
  /** Explicit weapon declaration tied to one melee profile. */
  clawsOffenseId?: string;
  /**
   * Per-simulation buffs (point 6). Replace WHICH of the character's own buff
   * profiles are active for this run — independent of what's toggled on the
   * saved character. If omitted, the character's own `activeBuffProfileIds` apply.
   */
  overrideActiveBuffProfileIds?: string[];
  /**
   * Extra, temporary buff profiles applied on top (e.g. a simulation-only
   * "+2 siły" experiment). Applied after the active profiles, just like the
   * app's existing buff mechanism.
   */
  extraBuffProfiles?: BuffProfile[];
  /** Static positional context (set by the Scenario), read by `when` conditions. */
  positional?: { airborne?: boolean; charging?: boolean };
  /** Starting essence pool for this simulation. */
  startingResources?: { essence?: number };
  /**
   * PowerSpecifications (by id) needed to resolve a character's spells into
   * damage offenses. The `Character` graph carries only `powerSpecificationId`
   * references, so these must be loaded separately and injected here. Without
   * them, `spells` is empty.
   */
  powerSpecifications?: Record<string, PowerSpecification>;
  /** Which PowerOffense (index) each power uses for its spells. Defaults to 0. */
  spellOffenseSelection?: Record<string, number>;
  /** Active stance/state for this run, pre-resolved to rank families by the app
   * layer (the character sheet doesn't carry them — chosen in the picker). */
  stance?: SnapshotMode;
  /** Reserved entry for Perfekcja. Inactive until the maneuver is declared. */
  perfectionStance?: SnapshotMode;
  /** Stances available to switch into at round start. */
  stanceOptions?: SnapshotMode[];
  usesShield?: boolean;
  criticalReduction?: number;
  state?: SnapshotMode;
};

/** Build the castable spells for a character, resolving Power → spec → offense. */
function buildSpells(
  powers: Character["powers"],
  specs: Record<string, PowerSpecification> | undefined,
  selection: Record<string, number> | undefined,
): SnapshotSpell[]
{
  if (!specs) return [];
  const spells: SnapshotSpell[] = [];
  for (const power of powers)
  {
    const spec = specs[power.powerSpecificationId];
    if (!spec || spec.offenses.length === 0) continue;
    const index = Math.min(Math.max(0, selection?.[power.id] ?? 0), spec.offenses.length - 1);
    const po = spec.offenses[index]!;
    for (const spell of power.spells)
    {
      spells.push({
        id: spell.id,
        name: spell.name,
        offense: {
          id: `${spell.id}-off`,
          name: spell.name,
          leadingWeapon: po.spellOffense,
          secondaryWeapon: undefined,
          damageBonus: po.spellDamage,
          additionalDamageBonus: undefined,
        },
        // v1: cost at the power's level as spell strength (fixed cost ignores it).
        costEssence: calculateSpellCost(spell.cost, power.level ?? 1),
        castTime: spell.castTime,
        cooldown: spell.cooldown,
      });
    }
  }
  return spells;
}

/** The duel owns both mode slots. Saved sheet toggles would survive a switch or double an explicit selection. */
export function duelProfileSource(character: Character): Character
{
  return { ...character, activeStanceModifierProfileIds: [], activeStateModifierProfileIds: [] };
}

/**
 * Build a `CombatantSnapshot` from a character, baking in active modifiers.
 */
export function toCombatantSnapshot(character: Character, options: SnapshotOptions = {}): CombatantSnapshot
{
  const defaultOffenseId = options.offenseId && character.offenses.some(o => o.id === options.offenseId)
    ? options.offenseId : character.defaultOffenseId;
  const base = selectDefaultOffense({ offenses: character.offenses, defaultOffenseId });
  const meleeProfile = (options.attackKind ?? "melee") === "melee" && base &&
    (!options.offenseId || options.offenseId === base.id) && canFocusOffense(character.offenses, base.id) ? base : undefined;
  const unarmed = meleeProfile && options.unarmedOffenseId === meleeProfile.id;
  const omitted = unarmed ? unarmedBaseDice(meleeProfile) : 0;
  // Remove sheet dice before adding explicit effects. Old replays already contain a resolved snapshot.
  const source = omitted > 0
    ? { ...character, offenses: character.offenses.map(o => o === base ? withoutBaseDamageDice(o) : o) }
    : character;
  const withActiveOverride = options.overrideActiveBuffProfileIds
    ? { ...source, activeBuffProfileIds: options.overrideActiveBuffProfileIds }
    : source;
  let buffed = applyActiveBuffProfile(duelProfileSource(withActiveOverride));
  if (options.extraBuffProfiles && options.extraBuffProfiles.length > 0)
    buffed = applyBuffProfiles(buffed, options.extraBuffProfiles);

  const { ranks, notes } = readEventPerks(buffed.perks);
  const held = readWarriorPerks(buffed.perks ?? []);
  const perks = unarmed ? { ...held, weaponFocus: 0 } : held;
  const selected = selectDefaultOffense({ offenses: buffed.offenses, defaultOffenseId });
  const clawsOffenseId = meleeProfile && options.clawsOffenseId === meleeProfile.id ? meleeProfile.id : undefined;
  const defensiveRank = unarmed ? defensiveMartialRank(buffed.perks ?? []) : 0;
  const maneuvers = (options.maneuverDefinitions ?? buffed.maneuvers.map(toManeuverDefinition))
    .map(m => duelManeuver(m, !!clawsOffenseId));
  for (const note of notes)
  {
    if (note.area !== "doubles" || note.support === "manual") continue;
    if (options.attackKind && options.attackKind !== "melee")
    {
      note.support = "manual";
      note.reason = "Wybrany atak nie jest atakiem wręcz. Premia za dublet nie zadziała.";
    }
    else if (!selected)
    {
      note.support = "manual";
      note.reason = "Brak wybranego profilu broni do sprawdzenia dubletu.";
    }
    else
    {
      const weaponDice = [selected.leadingWeapon, selected.secondaryWeapon]
        .reduce((count, weapon) => count + (weapon && weapon.grade > 0 ? weapon.amount : 0), 0);
      if (weaponDice < 2)
      {
        note.support = "partial";
        note.reason = "Profil początkowy ma mniej niż dwie rzucane kości broni. Lab sprawdzi dublet, jeśli w ciosie zostaną co najmniej dwie takie kości.";
      }
    }
  }
  const focusOffenseId = options.attackKind !== "rangedMagic" && perks.weaponFocus > 0
    && (!options.offenseId || options.offenseId === selected?.id)
    && selected?.id === options.focusOffenseId && canFocusOffense(buffed.offenses, options.focusOffenseId)
    ? options.focusOffenseId : undefined;

  return {
    ...ranks,
    ...(notes.length ? { eventNotes: notes } : {}),
    id: buffed.id,
    name: buffed.name,
    maxHp: calculateTotalHealthForCharacter(buffed),
    barrier: buffed.health.barrier,
    lethalRounds: buffed.health.lethalRounds,
    lethalHealth: buffed.health.lethalHealth,
    defenses: buffed.defenses,
    ...(options.criticalReduction && Number.isSafeInteger(options.criticalReduction) && options.criticalReduction > 0
      ? { criticalReduction: options.criticalReduction } : {}),
    defaultDefenseId: buffed.defaultDefenseId,
    offenses: focusOffenseId
      ? buffed.offenses.map(o => o === selected ? withWeaponFocus(o, perks.weaponFocus) : o)
      : buffed.offenses,
    defaultOffenseId,
    ...(options.attackKind === "rangedPhysical" && base && /^strzał raz na (?:2 tury|dwie rundy)\.?$/iu.test(base.description?.trim() ?? "")
      && { reloadAfterShot: true as const }),
    ...(clawsOffenseId && maneuvers.some(m => m.effects.some(usesClaws)) && { clawsOffenseId }),
    ...(perks.greaterFencing || perks.weaponFocus ? { warriorPerks: { ...perks, focusOffenseId } } : {}),
    maneuvers,
    spells: buildSpells(buffed.powers, options.powerSpecifications, options.spellOffenseSelection),
    stance: options.stance,
    ...(options.perfectionStance && maneuvers.some(m => m.warrior === "perfection") &&
      { perfectionStance: duelStanceOption(options.perfectionStance) }),
    stanceOptions: options.stanceOptions?.map(duelStanceOption),
    state: options.state,
    usesShield: options.usesShield,
    ...(options.usesHeavyArmor !== undefined && { usesHeavyArmor: options.usesHeavyArmor }),
    ...(unarmed && {
      unarmedOffenseId: meleeProfile.id,
      ...(options.addMartialParry && { addMartialParry: true }),
      ...(options.addMartialDamage && { addMartialDamage: true }),
      ...(defensiveRank && {
        defensiveMartialRank: defensiveRank,
        ...(options.defensiveMartialMissing && { defensiveMartialMissing: true }),
      }),
    }),
    ...(meleeProfile && options.unarmedOffenseId !== meleeProfile.id && options.unarmedAdvantage &&
      { unarmedAdvantage: options.unarmedAdvantage }),
    ...(options.gloveGuard && maneuvers.some(m => m.warrior === "gloveGuard") && { gloveGuard: options.gloveGuard }),
    ...(selected && options.attackKind !== "rangedMagic" && options.assassinDice &&
      (!options.offenseId || options.offenseId === selected.id) &&
      (options.assassinDice.sixthSensePool || maneuvers.some(m => m.warrior === "throatCut" || m.warrior === "assassinMove")) &&
      { assassinDice: options.assassinDice }),
    ...(selected && options.attackKind === "rangedPhysical" && options.advancedShots &&
      maneuvers.some(m => isAdvancedShot(m.warrior)) && { advancedShots: options.advancedShots }),
    ...(selected && options.devilPool && options.attackKind !== "rangedMagic" &&
      (!options.offenseId || options.offenseId === selected.id) && maneuvers.some(m => m.warrior === "devilPunishment") &&
      { devilPool: options.devilPool }),
    ...(selected && options.attackKind !== "rangedMagic" && options.deflectedWeapon &&
      (!options.offenseId || options.offenseId === selected.id) && selected[options.deflectedWeapon]?.amount &&
      { deflectedWeapon: options.deflectedWeapon }),
    ...(meleeProfile && !unarmed && options.knightWeapon && selected?.[options.knightWeapon]?.amount && { knightWeapon: options.knightWeapon }),
    ...(omitted > 0 && { unarmedDamageDiceOmitted: omitted }),
    ...balanceForDuel(buffed.talents, options.balanceBonusOverride),
    initiative: buffed.attributes.initiative,
    precision: buffed.attributes.precision,
    reflex: buffed.attributes.reflex,
    ...(maneuvers.some(maneuver => maneuver.warrior === "killingArt") && { baseArtifice: character.attributes.artifice.value }),
    skills: { attributes: buffed.attributes, characteristics: buffed.characteristics },
    positional: options.positional,
    startingResources: options.startingResources,
    attackKind: options.attackKind ?? "melee",
    buffProfiles: buffed.buffProfiles,
  };
}

/** The offense a combatant leads with (default, or the first available). */
export function selectDefaultOffense(snapshot: Pick<CombatantSnapshot, "offenses" | "defaultOffenseId">): Offense | undefined
{
  if (snapshot.offenses.length === 0) return undefined;
  const byDefault = snapshot.defaultOffenseId
    ? snapshot.offenses.find(o => o.id === snapshot.defaultOffenseId)
    : undefined;
  return byDefault ?? snapshot.offenses[0];
}

/** Informational contribution after actual dice removal. No second application. */
export function focusContribution(snapshot: CombatantSnapshot, offenseId: string, dice: number): FocusContribution | undefined
{
  const perks = snapshot.warriorPerks;
  if (!perks?.weaponFocus || snapshot.attackKind === "rangedMagic") return undefined;
  return { dice, grade: perks.weaponFocus, added: perks.focusOffenseId === offenseId };
}

/** The defense a combatant guards with (default, or the first available). */
export function selectDefaultDefense(snapshot: CombatantSnapshot): Defense | undefined
{
  if (snapshot.defenses.length === 0) return undefined;
  const byDefault = snapshot.defaultDefenseId
    ? snapshot.defenses.find(d => d.id === snapshot.defaultDefenseId)
    : undefined;
  return byDefault ?? snapshot.defenses[0];
}
