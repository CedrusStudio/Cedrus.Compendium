import { BookOpen } from "lucide-react";
import { ConditionalPerks } from "@/application/common/combat/ConditionalPerks";
import type { Perk } from "@/domain/characters/Perk";
import type { EventPerks } from "@/domain/characters/combat/complexRules";
import { Button } from "@/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/ui/sheet";
import PerksList from "../details/PerksList";

export default function CombatPassives({ perks, ranks }: { perks: Perk[]; ranks: EventPerks })
{
  if (!perks.length) return null;
  const otherPerks = perks.filter(perk =>
    !(perk.name === "Riposta" && perk.grade === ranks.riposte)
    && !(perk.name === "Stalowy Opór" && perk.grade === ranks.steelResistance));
  const hasConditional = Boolean(ranks.riposte || ranks.steelResistance);
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" size="sm" variant="ghost"><BookOpen aria-hidden />Pasywy</Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Pasywy</SheetTitle>
          <SheetDescription>Atuty z karty postaci i warunki ich użycia.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {hasConditional && <ConditionalPerks {...ranks} manual />}
          {otherPerks.length > 0 && <PerksList perks={otherPerks} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
