import type { Power } from '@/domain/characters/combat/Power';
import { displayedText as t } from '@/common/translations';

/** The ordinal distinguishes even two instances with the same name, type and level. */
export function powerChoice(power: Power, index: number) {
  const type = power.type === 'wiez' ? t.wiez : t.compendium_power_kind;
  return `#${index + 1} · ${power.name} · ${type} · ${t.level} ${power.level}`;
}
