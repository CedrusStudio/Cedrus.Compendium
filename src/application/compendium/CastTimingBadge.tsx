import { Badge } from "@/common/components/ui/badge";
import { getBadgeVariant } from "@/common/colors";
import { battleIcon, cooldownIcon } from "@/common/icons";
import { castTimingLabel, type Castable } from "@/domain/characters/Castable";

export function CastTimingBadge({ castTime, cooldown }: Pick<Castable, "castTime" | "cooldown">)
{
  const label = castTimingLabel({ castTime, cooldown });
  return (
    <Badge variant={getBadgeVariant(castTime)} className="min-h-9 px-2"
      role="img" aria-label={label} title={label}>
      <span>{castTime}</span>
      {cooldownIcon()}
      <span>{cooldown || battleIcon("scale-90")}</span>
    </Badge>
  );
}
