"use client";

import type { Mode } from "@/domain/characters/combat/Mode";
import { reviewedWarlord } from "@/domain/characters/combat/warlord";
import { projectWarriorMode, type ModeSlot } from "@/domain/combat-lab/effects/warriorModes";
import { describeEffects } from "@/domain/combat-lab/effects/describeManeuver";
import { LabEffectSummary } from "./LabEffectSummary";

export default function ModeEffectsInfo({ mode, slot }: { mode: Mode; slot: ModeSlot })
{
  const projected = projectWarriorMode(slot, mode);
  const effects = projected ?? mode.effects ?? [];
  const rule = !!projected || (slot === "stance" && reviewedWarlord(mode));
  return <LabEffectSummary source={mode.description} detail={mode.simulatable === false ? "" : describeEffects(effects)}
    count={effects.length} rule={rule} excluded={mode.simulatable === false} reason={mode.unsupportedReason} />;
}
