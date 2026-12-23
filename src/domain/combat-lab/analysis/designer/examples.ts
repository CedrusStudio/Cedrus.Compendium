import type { Defense } from "@/domain/characters/combat/Defense";
import type { Statistic } from "@/domain/characters/statistics/Statistic";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { Effect } from "../../effects/Effect";
import type { CombatantSnapshot } from "../../engine/CombatantSnapshot";

function stat(value: number, grade = 3): Statistic
{
  return { value, grade, bonus: 0, testBonus: 0 };
}

type ExampleBuild =
{
  id: string;
  name: string;
  weapon: string;
  amount: number;
  grade: number;
  damage: number;
  initiative: number;
  defense: Pick<Defense, "protection" | "parry" | "block" | "dodge">;
};

function exampleSnapshot(build: ExampleBuild): CombatantSnapshot
{
  const offenseId = build.id + "-weapon";
  const defenseId = build.id + "-guard";
  const attributes = {
    initiative: stat(build.initiative), precision: stat(4), reflex: stat(5),
    fencing: stat(6), artifice: stat(2), martialArt: stat(3),
    horsemanship: stat(0), fortitude: stat(4), willpower: stat(3),
  };
  return {
    id: build.id,
    name: build.name,
    maxHp: 36,
    barrier: 0,
    lethalRounds: 0,
    lethalHealth: 0,
    offenses: [{
      id: offenseId, name: build.weapon,
      leadingWeapon: {
        amount: build.amount, grade: build.grade, bonus: 0, isPhantom: false,
        critical: { power: 0, range: 0 },
      },
      damageBonus: { amount: 0, grade: 0, bonus: build.damage, isPhantom: false },
    }],
    defaultOffenseId: offenseId,
    defenses: [{ id: defenseId, name: "Obrona", immunity: 0, resistance: 0, bonus: 0, ...build.defense }],
    defaultDefenseId: defenseId,
    usesShield: build.defense.block > 0,
    maneuvers: [],
    spells: [],
    initiative: attributes.initiative,
    precision: attributes.precision,
    reflex: attributes.reflex,
    skills: {
      attributes,
      characteristics: {
        strength: stat(5), dexterity: stat(5), constitution: stat(5),
        mind: stat(3), charisma: stat(2), spellborn: stat(0),
      },
    },
    attackKind: "melee",
    buffProfiles: [],
  };
}

function exampleManeuver(id: string, name: string, description: string, effect: Effect)
{
  return toManeuverDefinition({
    id, name, description, grade: 1, price: 2, castTime: "Standardowa", cooldown: 2,
    tags: [], simulatable: true, effects: [effect],
  });
}

/** Synthetic profiles, in the order focal fighter, fixed opponent, alternate archetype. */
export function designerExamples(): [CombatantSnapshot, CombatantSnapshot, CombatantSnapshot]
{
  const duelist = exampleSnapshot({
    id: "designer-duelist", name: "Runa z Przesmyku · fechmistrzyni (przykład)",
    weapon: "Rapier", amount: 2, grade: 4, damage: 1, initiative: 4,
    defense: { protection: 2, parry: 3, block: 0, dodge: 1 },
  });
  duelist.maneuvers = [
    exampleManeuver(
      "designer-thrust", "Pchnięcie w lukę", "Atak wręcz z premią +3 obrażeń.",
      { type: "roll", modifier: "meleeDamage", bonus: 3 },
    ),
    exampleManeuver(
      "designer-cut", "Cięcie z rozmachu", "Atak wręcz z dodatkową kością k6 obrażeń.",
      { type: "roll", modifier: "meleeDamage", grade: 3 },
    ),
  ];

  const opponent = exampleSnapshot({
    id: "designer-opponent", name: "Doran z Wrzosowisk · włócznik (przykład)",
    weapon: "Włócznia", amount: 2, grade: 4, damage: 2, initiative: 3,
    defense: { protection: 4, parry: 2, block: 0, dodge: 1 },
  });
  const shieldbearer = exampleSnapshot({
    id: "designer-shieldbearer", name: "Sawa z Kamieniołomu · tarczownik (przykład)",
    weapon: "Buzdygan", amount: 1, grade: 6, damage: 4, initiative: 2,
    defense: { protection: 6, parry: 1, block: 1, dodge: 0 },
  });
  return [duelist, opponent, shieldbearer];
}
