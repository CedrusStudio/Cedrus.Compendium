import { canUseCombatAction, type CombatCastableAction } from "@/domain/characters/combat/CombatActions";
import type { Entity } from "@/domain/Entity";

export type Castable = Entity &
{
  castTime: CastTime;
  cooldown?: number;
}

export type CastTime = "Pełnorundowa" | "Standardowa" | "Natychmiastowa" | "Nadnatychmiastowa";

export const allowedCastTimes = [
  "Pełnorundowa",
  "Standardowa",
  "Natychmiastowa",
  "Nadnatychmiastowa",
] as const satisfies readonly CastTime[];

export function castTimingLabel({ castTime, cooldown }: Pick<Castable, "castTime" | "cooldown">, inlineRule = ""): string
{
  if (!cooldown && /\braz na walkę(?!\p{L})/iu.test(inlineRule)) return castTime;
  return `${castTime} · ${cooldown ? `odnowienie ${cooldown}` : "raz na walkę"}`;
}

export type EndTurn = "end";
type CastableHistoryEntry = Castable & { kind?: CombatCastableAction["kind"] };

export function canUseCastable(castable: Castable, history: readonly (CastableHistoryEntry | EndTurn)[]): boolean
{
  return canUseCombatAction({ ...castable, kind: "maneuver" }, actionHistory(history, "maneuver"));
}

export function canUseSpell(castable: Castable, history: readonly (CastableHistoryEntry | EndTurn)[]): boolean
{
  return canUseCombatAction({ ...castable, kind: "spell" }, actionHistory(history, "spell"));
}

function actionHistory(
  history: readonly (CastableHistoryEntry | EndTurn)[],
  defaultKind: CombatCastableAction["kind"],
)
{
  return history.map(entry => entry === "end" ? entry : {
    ...entry,
    kind: entry.kind ?? ("cost" in entry ? "spell" : defaultKind),
  });
}
