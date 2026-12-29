import type { SkillRef } from "../effects/Effect";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { selectDefaultOffense, type CombatantSnapshot } from "./CombatantSnapshot";
import { isUnarmedAttack } from "./unarmed";

const martialArt = "martialArt";
const strength = "strength";
const dexterity = "dexterity";
const artifice = "artifice";
const fencing = "fencing";

const skills = {
  martialArt: { group: "attributes", key: martialArt },
  artifice: { group: "attributes", key: artifice },
  fencing: { group: "attributes", key: fencing },
  fortitude: { group: "attributes", key: "fortitude" },
  strength: { group: "characteristics", key: strength },
  dexterity: { group: "characteristics", key: dexterity },
} as const satisfies Record<string, SkillRef>;

export type DuelContestSkill = keyof typeof skills;

type ContestPool = { skills: DuelContestSkill[]; mod: (grade: number) => number; useFirstSkillDie?: true };

function pool(keys: DuelContestSkill[], mod: ContestPool["mod"] = () => 0): ContestPool
{
  return { skills: keys, mod };
}

function martialPool(other: "artifice" | "strength", mod?: ContestPool["mod"]): ContestPool
{
  return firstSkillDie([martialArt, other], mod);
}

function firstSkillDie(keys: DuelContestSkill[], mod?: ContestPool["mod"]): ContestPool
{
  return { ...pool(keys, mod), useFirstSkillDie: true };
}

const martialArtArtifice = martialPool(artifice);
const artificePool = pool([artifice]);
const fencingPool = pool([fencing]);
const strengthPool = pool([strength]);
const fencingOrArtifice = [fencingPool, artificePool];

const contestRules = {
  rogueAttack: { attacker: martialArtArtifice, defender: [martialArtArtifice, martialPool(strength)], unarmedTarget: true },
  moneyChanger: {
    attacker: martialPool(artifice, grade => grade - 1),
    defender: [martialArtArtifice, martialPool(strength, () => 2)], unarmedTarget: true,
  },
  lowKick: { attacker: artificePool, defender: [artificePool, strengthPool] },
  killingArt: { attacker: artificePool, defender: fencingOrArtifice },
  rogueGrip: { attacker: artificePool, defender: [pool([strength], grade => 4 - grade)] },
  fencerDuel: { attacker: fencingPool, defender: fencingOrArtifice },
  guardBreak: { attacker: pool([martialArt], () => -3), defender: [pool([martialArt]), artificePool, pool([dexterity])] },
  cunningTurn: { attacker: artificePool, defender: fencingOrArtifice },
  bleedingStrike: { attacker: artificePool, defender: [pool(["fortitude"])] },
  falseFeint: { attacker: artificePool, defender: fencingOrArtifice, reactive: true },
  deadlyPrecision: {
    attacker: firstSkillDie([artifice, dexterity]),
    defender: [firstSkillDie([artifice, strength]), firstSkillDie([artifice, dexterity]),
      firstSkillDie([fencing, strength]), firstSkillDie([fencing, dexterity])],
  },
} satisfies Record<string, { attacker: ContestPool; defender: ContestPool[]; unarmedTarget?: boolean; reactive?: boolean }>;

export type DuelContestKind = keyof typeof contestRules;

export function isDuelContest(marker: ManeuverDefinition["warrior"]): marker is Exclude<DuelContestKind, "falseFeint">
{
  return marker !== undefined && marker !== "falseFeint" && Object.hasOwn(contestRules, marker);
}

export function isPhysicalTrickContest(kind: ManeuverDefinition["warrior"]): kind is "cunningTurn" | "bleedingStrike" | "deadlyPrecision"
{
  return kind === "cunningTurn" || kind === "bleedingStrike" || kind === "deadlyPrecision";
}

export function duelContestProfile(snapshot: CombatantSnapshot, kind?: DuelContestKind)
{
  return snapshot.attackKind === "melee" || (snapshot.attackKind === "rangedPhysical" && isPhysicalTrickContest(kind))
    ? selectDefaultOffense(snapshot) : undefined;
}

export function canUseDuelContest(snapshot: CombatantSnapshot, kind: DuelContestKind, target?: CombatantSnapshot): boolean
{
  if ("reactive" in contestRules[kind]) return true;
  return !!duelContestProfile(snapshot, kind) && (!("unarmedTarget" in contestRules[kind]) || !!target && isUnarmedAttack(target));
}

export function duelContestPools(kind: DuelContestKind, grade: number)
{
  return makePools(contestRules[kind], grade);
}

export function deflectionPools()
{
  return makePools({ attacker: artificePool, defender: [fencingPool, artificePool, strengthPool] }, 1);
}

function makePools({ attacker, defender }: { attacker: ContestPool; defender: ContestPool[] }, grade: number)
{
  const side = ({ skills: keys, mod, useFirstSkillDie }: ContestPool) => ({
    pool: keys.map(key => ({ anyOf: [skills[key]] })), modifier: mod(grade), useFirstSkillDie,
  });
  return { attacker: side(attacker), defender: defender.map(side) };
}

export function duelContestTestsSkill(kind: DuelContestKind, skill: DuelContestSkill): boolean
{
  return contestRules[kind].defender.some(pool => pool.skills.includes(skill));
}
