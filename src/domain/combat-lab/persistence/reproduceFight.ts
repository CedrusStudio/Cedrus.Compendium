/**
 * Reproduce a single fight from a saved simulation. Because the engine is
 * deterministic within a rules version, the stored configuration and seed
 * can reconstruct a log only when the matching rules are available.
 */

import { advancedShotsSchema, assassinPreferencesSchema } from "./duelSnapshot";
import { isTrickRule } from "../engine/trickRules";
import { isDuelRule, duelRanks, matchesDuelRank } from "../engine/duelRules";
import { isBestiaryRule, bestiaryRanks } from "../engine/bestiaryRules";
import { isPriorityRule, isProfileRule } from "../engine/profileRules";
import { DEVIL_AEGIS_COST, isRestoredRule } from "../engine/restoredRules";
import { COMBAT_RULES_VERSION, DUEL_26_RULES_VERSION, DUEL_25_RULES_VERSION, DUEL_24_RULES_VERSION, DUEL_23_RULES_VERSION, DUEL_22_RULES_VERSION, DUEL_21_RULES_VERSION, DUEL_20_RULES_VERSION, DUEL_19_RULES_VERSION, DUEL_18_RULES_VERSION, DUEL_17_RULES_VERSION, DUEL_16_RULES_VERSION, DUEL_15_RULES_VERSION, DUEL_14_RULES_VERSION, DUEL_13_RULES_VERSION, supportsDecisionReplay, DUEL_6_RULES_VERSION, DUEL_7_RULES_VERSION, DUEL_8_RULES_VERSION, DUEL_9_RULES_VERSION, DUEL_10_RULES_VERSION, DUEL_11_RULES_VERSION, DUEL_12_RULES_VERSION, type SavedPolicy, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { isTacticalPolicyName } from "../engine/ai/policyNames";
import { legacyValuePolicy } from "../engine/ai/policy";
import { isLegacyClawProjection } from "../engine/graspingClaws";
import { resolvePolicy } from "@/domain/combat-lab/engine/ai/resolvePolicy";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";

export { resolvePolicy as resolveSavedPolicy };

function hasReplayIdentity(snapshot: CombatantSnapshot): boolean
{
  return typeof snapshot?.id === "string" && snapshot.id.trim() !== "" && Array.isArray(snapshot.maneuvers);
}

function preW11Identity(snapshot: CombatantSnapshot): boolean
{
  return hasReplayIdentity(snapshot) && !("unarmedDamageDiceOmitted" in snapshot) && !("balanceVariant" in snapshot);
}

function legacyIdentity(snapshot: CombatantSnapshot): boolean
{
  return preW11Identity(snapshot) && snapshot.unarmedOffenseId === undefined && snapshot.unarmedAdvantage === undefined
    && snapshot.knightWeapon === undefined && snapshot.usesHeavyArmor === undefined && snapshot.balance === undefined
    && snapshot.addMartialParry === undefined && snapshot.addMartialDamage === undefined
    && snapshot.defensiveMartialRank === undefined && snapshot.defensiveMartialMissing === undefined;
}

/** Duel-6 replays use frozen effects. A warrior marker requires duel-7. */
export function isDuel6CompatibleSnapshot(snapshot: CombatantSnapshot): boolean
{
  return legacyIdentity(snapshot) && snapshot.maneuvers.every(maneuver =>
    maneuver != null && typeof maneuver === "object" && !("warrior" in maneuver));
}

const duel7Markers = new Set(["revenge", "guard", "zeal", "echo", "preciseStrike"]);
const duel8Markers = new Set([...duel7Markers, "suddenCover", "secretGuard", "piercingStrike", "sweepingStrike"]);

const equipmentMarkers = new Set([...duel8Markers, "knightlyMove", "steelClad", "shieldAttack", "tailTuck", "boxerGuard"]);

function compatibleMarkers(snapshot: CombatantSnapshot, markers: ReadonlySet<string>): boolean
{
  return snapshot.maneuvers.every(m => m != null && typeof m === "object" &&
    (!("warrior" in m) || (m.warrior !== undefined && markers.has(m.warrior))));
}

/** Archived snapshots cannot use the catalog effects added after duel-15.
 * A reviewed W7 projection already carried a claws marker in old saves. */
function hasCatalogEffects(snapshot: CombatantSnapshot | undefined): boolean
{
  const pending: unknown[] = [snapshot?.state, snapshot?.stance, snapshot?.perfectionStance, snapshot?.stanceOptions];
  if (Array.isArray(snapshot?.maneuvers))
    for (const maneuver of snapshot.maneuvers)
      pending.push(isLegacyClawProjection(maneuver) ? { ...maneuver, effects: [] } : maneuver);
  const visited = new Set<object>();
  while (pending.length)
  {
    const value = pending.pop();
    if (value === null || typeof value !== "object" || visited.has(value)) continue;
    visited.add(value);
    if (("roundsIncludingCurrent" in value && value.roundsIncludingCurrent === true) ||
      ("profileDice" in value && value.profileDice === "claws")) return true;
    for (const child of Object.values(value)) if (child && typeof child === "object") pending.push(child);
  }
  return false;
}

export function canReplay(configuration: SavedSimulationConfiguration): boolean
{
  const { a, b, rulesVersion } = configuration;
  if (a?.id === b?.id) return false;
  const supportsTricks = rulesVersion === COMBAT_RULES_VERSION;
  const supportsDuelRules = supportsTricks || rulesVersion === DUEL_26_RULES_VERSION;
  const supportsStances = supportsDuelRules || rulesVersion === DUEL_25_RULES_VERSION;
  const supportsBestiary = supportsStances || rulesVersion === DUEL_24_RULES_VERSION;
  // Old runs never re-project a catalog entry. Frozen built-in rules cannot carry a second damage source.
  if ([a, b].some(snapshot => {
    if (snapshot?.perfectionStance !== undefined && !supportsStances) return true;
    if (snapshot?.baseArtifice !== undefined && (!supportsDuelRules || !Number.isFinite(snapshot.baseArtifice))) return true;
    if (snapshot?.deflectedWeapon !== undefined && (!supportsDuelRules ||
      (snapshot.deflectedWeapon !== "leadingWeapon" && snapshot.deflectedWeapon !== "secondaryWeapon"))) return true;
    if (snapshot?.assassinDice !== undefined && (!supportsTricks ||
      !assassinPreferencesSchema.safeParse(snapshot.assassinDice).success)) return true;
    if (snapshot?.advancedShots !== undefined && (!supportsDuelRules ||
      !advancedShotsSchema.safeParse(snapshot.advancedShots).success)) return true;
    if (snapshot?.gloveGuard !== undefined && (!supportsBestiary ||
      (snapshot.gloveGuard !== "strength" && snapshot.gloveGuard !== "dexterity"))) return true;
    if (snapshot?.devilPool !== undefined && (!supportsBestiary ||
      (snapshot.devilPool !== "damageBonus" && snapshot.devilPool !== "additionalDamageBonus"))) return true;
    return Array.isArray(snapshot?.maneuvers) && snapshot.maneuvers.some(m => {
      if (isDuelRule(m?.warrior))
      {
        if (!supportsTricks && isTrickRule(m.warrior)) return true;
        const rank = duelRanks.find(row => row.rule === m.warrior && row.grade === m.grade);
        return !supportsDuelRules || !rank || !matchesDuelRank(m, rank) ||
          m.simulatable != null || m.unsupportedReason != null;
      }
      if (!isBestiaryRule(m?.warrior)) return false;
      const rank = bestiaryRanks.find(row => row.rule === m.warrior && row.grade === m.grade);
      if (!supportsStances &&
        (m.warrior === "perfection" || m.warrior === "flash" || m.warrior === "dissonanceShot")) return true;
      return !supportsBestiary || !rank || m.name !== rank.name || m.castTime !== rank.castTime ||
        m.cooldown !== rank.cooldown || m.simulatable != null || m.unsupportedReason != null || m.effects?.length !== 0 ||
        m.cost?.castTime !== rank.castTime || m.cost.essence != null || m.hardRequirements?.length !== 0;
    });
  })) return false;
  const supportsRestoredRules = supportsBestiary || rulesVersion === DUEL_23_RULES_VERSION || rulesVersion === DUEL_22_RULES_VERSION || rulesVersion === DUEL_21_RULES_VERSION || rulesVersion === DUEL_20_RULES_VERSION;
  // Frozen M1 markers replace the partial stat. Never run both or accept a modified cost.
  if ([a, b].some(snapshot => Array.isArray(snapshot?.maneuvers) && snapshot.maneuvers.some(m =>
    isRestoredRule(m?.warrior) && (!supportsRestoredRules || m.effects?.length !== 0 ||
      m.simulatable === false || m.grade !== 1 || m.cost?.castTime !== m.castTime ||
      m.cost?.essence !== (m.warrior === "devilAegis" ? DEVIL_AEGIS_COST : undefined))))) return false;
  const supportsProfiles = supportsRestoredRules || rulesVersion === DUEL_19_RULES_VERSION || rulesVersion === DUEL_18_RULES_VERSION;
  if (!supportsProfiles && [a, b].some(snapshot =>
    snapshot?.reloadAfterShot || (Array.isArray(snapshot?.maneuvers) && snapshot.maneuvers.some(m => isProfileRule(m?.warrior))))) return false;
  if (rulesVersion === DUEL_18_RULES_VERSION && [a, b].some(snapshot =>
    Array.isArray(snapshot?.maneuvers) && snapshot.maneuvers.some(m => isPriorityRule(m?.warrior)))) return false;
  if (!supportsProfiles && rulesVersion !== DUEL_17_RULES_VERSION && rulesVersion !== DUEL_16_RULES_VERSION && (hasCatalogEffects(a) || hasCatalogEffects(b))) return false;

  const supportsDecisions = supportsDecisionReplay(rulesVersion);
  if (!supportsDecisions &&
    [configuration.policyA, configuration.policyB].some(policy => policy && isTacticalPolicyName(policy.name))) return false;
  if (supportsDecisions || rulesVersion === DUEL_12_RULES_VERSION || rulesVersion === DUEL_11_RULES_VERSION)
    return hasReplayIdentity(a) && hasReplayIdentity(b);

  if (rulesVersion === DUEL_10_RULES_VERSION || rulesVersion === DUEL_9_RULES_VERSION)
  {
    const identity = rulesVersion === DUEL_10_RULES_VERSION ? hasReplayIdentity : preW11Identity;
    return identity(a) && identity(b) && compatibleMarkers(a, equipmentMarkers) && compatibleMarkers(b, equipmentMarkers);
  }

  const markers = rulesVersion === DUEL_7_RULES_VERSION ? duel7Markers : rulesVersion === DUEL_8_RULES_VERSION ? duel8Markers : undefined;
  if (markers) return legacyIdentity(a) && legacyIdentity(b) && compatibleMarkers(a, markers) && compatibleMarkers(b, markers);

  return rulesVersion === DUEL_6_RULES_VERSION && isDuel6CompatibleSnapshot(a) && isDuel6CompatibleSnapshot(b);
}

/**
 * Rebuild the `CombatLog` for the fight at `seed` within a saved run's seed
 * range. Pass `configuration.seedStart + i` to get the i-th fight of the run.
 */
export function reproduceFight(configuration: SavedSimulationConfiguration, seed: number): CombatLog
{
  if (!canReplay(configuration)) throw new Error("Simulation requires a matching rules version and distinct participants.");
  const { rulesVersion } = configuration;
  const legacyFollowUpStrike = rulesVersion !== COMBAT_RULES_VERSION && rulesVersion !== DUEL_26_RULES_VERSION && rulesVersion !== DUEL_25_RULES_VERSION && rulesVersion !== DUEL_24_RULES_VERSION && rulesVersion !== DUEL_23_RULES_VERSION;
  const legacySpellEstimate = legacyFollowUpStrike && rulesVersion !== DUEL_22_RULES_VERSION;
  const legacyInitiative = legacySpellEstimate && rulesVersion !== DUEL_21_RULES_VERSION;
  const legacyTargetPenalties = legacyInitiative && rulesVersion !== DUEL_20_RULES_VERSION && rulesVersion !== DUEL_19_RULES_VERSION
    && rulesVersion !== DUEL_18_RULES_VERSION && rulesVersion !== DUEL_17_RULES_VERSION;
  const legacyS1 = legacyTargetPenalties && rulesVersion !== DUEL_16_RULES_VERSION
    && rulesVersion !== DUEL_15_RULES_VERSION;
  const legacyW16 = legacyS1 && rulesVersion !== DUEL_14_RULES_VERSION;
  const legacyW14 = legacyW16 && rulesVersion !== DUEL_13_RULES_VERSION;
  const legacyW13 = legacyW14 && rulesVersion !== DUEL_12_RULES_VERSION;
  const preW11 = legacyW13 && rulesVersion !== DUEL_11_RULES_VERSION && rulesVersion !== DUEL_10_RULES_VERSION;
  const preW10 = preW11 && rulesVersion !== DUEL_9_RULES_VERSION;
  // A pre-W10 strategy spent Sudden Cover even when it could not affect a shot.
  const strategy = (policy?: SavedPolicy) => preW10 && policy?.name === "value"
    ? legacyValuePolicy : resolvePolicy(policy);
  return runCombat(configuration.a, configuration.b, {
    seed,
    legacyInitiative,
    legacyReactionWindows: legacyInitiative,
    legacySpellEstimate,
    legacyFollowUpStrike,
    legacyTargetPenalties,
    legacyS1,
    legacyW16,
    legacyW14,
    legacyW13,
    legacyDuel: preW10,
    legacyManeuverInterruptions: preW11,
    policyA: strategy(configuration.policyA),
    policyB: strategy(configuration.policyB),
    maxRounds: configuration.maxRounds,
    distanceST: configuration.distanceST,
  });
}
