import type { WarlordChoice } from "@/domain/characters/combat/warlord";
import { modeApplies, type ActiveBuff, type CombatantRuntime } from "./CombatState";
import type { AttackKind } from "./CombatantSnapshot";

export type ModeSlot = "stance" | "state";

export type ModeSource = {
  slot: ModeSlot;
  name: string;
  grade: number;
  ownerId?: string;
  choice?: WarlordChoice;
};

export type ModeContribution = {
  source: ModeSource;
  values: Partial<Record<ModeStatistic, number>>;
};

const statisticLabels = {
  damage: "premia do obrażeń",
  parry: "parowanie",
  dodge: "unik",
  block: "blok",
  protection: "ochrona pancerza",
  resistance: "odporność",
  immunity: "niewrażliwość",
  bonus: "redukcja unikalna",
} as const;

type ModeStatistic = keyof typeof statisticLabels;

export function sharesModeSource(a: ModeSource | undefined, b: ModeSource | undefined): boolean
{
  return a?.slot === b?.slot && a?.name === b?.name && a?.ownerId === b?.ownerId;
}

function modeContributions(
  runtime: CombatantRuntime,
  valuesOf: (buff: ActiveBuff) => Record<string, number>,
  incomingUnarmed = false,
): ModeContribution[] | undefined
{
  if (runtime.legacyW13) return;
  const contributions: ModeContribution[] = [];
  for (const buff of runtime.activeBuffs)
  {
    if (!buff.modeSource || !modeApplies(runtime, buff) || (buff.unarmedOnly && !incomingUnarmed)) continue;
    const values = Object.fromEntries(Object.entries(valuesOf(buff)).filter(([, value]) => value !== 0));
    if (Object.keys(values).length) contributions.push({ source: buff.modeSource, values });
  }
  return contributions.length ? contributions : undefined;
}

export function modeDamageContributions(runtime: CombatantRuntime, kind: AttackKind): ModeContribution[] | undefined
{
  return modeContributions(runtime, buff => ({
    damage: buff.profile.offense.damageBonus.bonus - (kind === "rangedMagic" ? buff.physicalDamage ?? 0 : 0),
  }));
}

export function modeDefenseContributions(runtime: CombatantRuntime, incomingUnarmed: boolean): ModeContribution[] | undefined
{
  return modeContributions(runtime, buff => buff.profile.defense, incomingUnarmed);
}

export function modeSourceLabel(source: ModeSource): string
{
  const slot = source.slot === "stance" ? "postawa" : "stan";
  const choice = source.choice === "attack" ? ", wariant obrażeń"
    : source.choice === "defense" ? ", wariant redukcji" : "";
  return `${slot} „${source.name}” (ranga ${source.grade}${choice})`;
}

export function describeModeContributions(contributions?: ModeContribution[]): string
{
  return contributions?.map(({ source, values }) => {
    const details = Object.entries(values).map(([field, value]) =>
      `${statisticLabels[field as ModeStatistic]} ${value > 0 ? "+" : ""}${value}`);
    return ` · ${modeSourceLabel(source)} ${details.join(", ")}`;
  }).join("") ?? "";
}
