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
  strength: { group: "characteristics", key: strength },
  dexterity: { group: "characteristics", key: dexterity },
} as const satisfies Record<string, SkillRef>;

export type DuelContestSkill = keyof typeof skills;

type ContestPool = { skills: DuelContestSkill[]; mod: (grade: number) => number; useMartialArtDie?: true };

function pool(keys: DuelContestSkill[], mod: ContestPool["mod"] = () => 0): ContestPool
{
  return { skills: keys, mod };
}

function martialPool(other: "artifice" | "strength", mod?: ContestPool["mod"]): ContestPool
{
  return { ...pool([martialArt, other], mod), useMartialArtDie: true };
}

const martialArtArtifice = martialPool(artifice);
const artificePool = pool([artifice]);
const fencingPool = pool([fencing]);
const strengthPool = pool([strength]);

const contestRules = {
  rogueAttack: { attacker: martialArtArtifice, defender: [martialArtArtifice, martialPool(strength)], unarmedTarget: true },
  moneyChanger: {
    attacker: martialPool(artifice, grade => grade - 1),
    defender: [martialArtArtifice, martialPool(strength, () => 2)], unarmedTarget: true,
  },
  lowKick: { attacker: artificePool, defender: [artificePool, strengthPool] },
  killingArt: { attacker: artificePool, defender: [fencingPool, artificePool] },
  rogueGrip: { attacker: artificePool, defender: [pool([strength], grade => 4 - grade)] },
  fencerDuel: { attacker: fencingPool, defender: [fencingPool, artificePool] },
  guardBreak: { attacker: pool([martialArt], () => -3), defender: [pool([martialArt]), artificePool, pool([dexterity])] },
} satisfies Record<string, { attacker: ContestPool; defender: ContestPool[]; unarmedTarget?: boolean }>;

export type DuelContestKind = keyof typeof contestRules;

export function isDuelContest(marker: ManeuverDefinition["warrior"]): marker is DuelContestKind
{
  return marker !== undefined && Object.hasOwn(contestRules, marker);
}

export function duelContestProfile(snapshot: CombatantSnapshot)
{
  return snapshot.attackKind === "melee" ? selectDefaultOffense(snapshot) : undefined;
}

export function canUseDuelContest(snapshot: CombatantSnapshot, kind: DuelContestKind, target?: CombatantSnapshot): boolean
{
  return !!duelContestProfile(snapshot) && (!("unarmedTarget" in contestRules[kind]) || !!target && isUnarmedAttack(target));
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
  const side = ({ skills: keys, mod, useMartialArtDie }: ContestPool) => ({
    pool: keys.map(key => ({ anyOf: [skills[key]] })), modifier: mod(grade), useMartialArtDie,
  });
  return { attacker: side(attacker), defender: defender.map(side) };
}

export function duelContestTestsSkill(kind: DuelContestKind, skill: DuelContestSkill): boolean
{
  return contestRules[kind].defender.some(pool => pool.skills.includes(skill));
}
