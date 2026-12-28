import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { groupModeFamilies } from "@/domain/combat-lab/effects/ModeDefinition";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { basicAttackPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { toCombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { isDuel6CompatibleSnapshot } from "@/domain/combat-lab/persistence/reproduceFight";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { ruleNotes } from "@/domain/combat-lab/engine/ruleCoverage";

export const study = {
  id: "W6-III-1",
  hp: 47,
  rounds: 10,
  phases: { screening: 100001, confirmation: 800001 },
  blockSize: 8,
  blocks: 768,
  protections: [2, 6],
  roles: ["A", "B"],
  stances: ["none", "defensive", "offensive"],
} as const;

export type Stance = typeof study.stances[number];
export type Role = typeof study.roles[number];
export type Armor = typeof study.protections[number];

// Frozen experimental inputs. No effect is attached to a production catalog entry.
function stanceFor(stance: Stance)
{
  if (stance === "none") return;
  const defensive = stance === "defensive";
  const [family] = groupModeFamilies([{
    id: stance, name: defensive ? "Postawa Defensywna" : "Postawa Ofensywna",
    grade: 3, price: 7, description: "", tags: [], simulatable: true,
    effects: effectsAuthoringSchema.parse([{
      type: "stat", mode: "self", duration: 0,
      ...(defensive ? { resistance: 4, physicalDamage: -3 } : { physicalDamage: 4, reductionBonus: -3 }),
    }]),
  }]);
  return selectMode("stance", family!, 3);
}

export function fighter(id: "focal" | "opponent", protection: Armor | 5, stance: Stance)
{
  const sheet = CreateEmptyCharacter({ name: id, shortName: id, tags: [], description: "" });
  const result = toCombatantSnapshot({
    ...sheet, id, maneuvers: [], perks: [], powers: [], stances: [], states: [],
    attributes: { ...sheet.attributes, initiative: { grade: 3, value: 3, bonus: 0, testBonus: 0 } },
    health: { ...sheet.health, vitality: study.hp, toughness: 0, bonus: 0, barrier: 0, lethalHealth: 0, lethalRounds: 0 },
    defenses: [{
      id: "guard", name: "Guard", parry: 8, dodge: 8, protection, bonus: 0, resistance: 0, block: 0, immunity: 0,
    }],
    defaultDefenseId: "guard",
    offenses: [{
      id: "sword", name: "Sword",
      leadingWeapon: { amount: 2, grade: 6, bonus: 3, isPhantom: false, critical: { power: 3, range: 1 } },
      damageBonus: { amount: 1, grade: 4, bonus: 7, isPhantom: false },
    }],
    defaultOffenseId: "sword",
  }, { stance: stanceFor(stance), usesShield: false, attackKind: "melee" });
  if (!isDuel6CompatibleSnapshot(result)) throw new Error("W6 requires duel-6 inputs");
  if (result.maxHp !== study.hp || ruleNotes(result).length || Boolean(result.stance) !== (stance !== "none"))
    throw new Error("Unexpected health or stance coverage in the W6 profile");
  return result;
}

export function configurations()
{
  const opponent = fighter("opponent", 5, "none");
  return study.protections.flatMap(armor => study.stances.flatMap(stance => {
    const focal = fighter("focal", armor, stance);
    return study.roles.map(role => ({
      armor, stance, role,
      fight: (seed: number) => runCombat(role === "A" ? focal : opponent, role === "A" ? opponent : focal, {
        seed, legacyDuel: true, legacyInitiative: true, legacyReactionWindows: true, legacyFollowUpStrike: true,
        maxRounds: study.rounds, policyA: basicAttackPolicy, policyB: basicAttackPolicy,
      }),
    }));
  }));
}
