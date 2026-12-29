import { BookOpen } from "lucide-react";
import { ConditionalPerks } from "@/application/common/combat/ConditionalPerks";
import type { Perk } from "@/domain/characters/Perk";
import type { EventPerks } from "@/domain/characters/combat/complexRules";
import { groupCombatPassives } from "@/domain/characters/combat/passiveReminders";
import { Button } from "@/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/ui/sheet";
import PerksList from "../details/PerksList";

export default function CombatPassives({ perks, ranks }: { perks: Perk[]; ranks: EventPerks })
{
  if (!perks.length) return null;
  const { reminders, automatic, remaining } = groupCombatPassives(perks, ranks);
  const hasConditional = Boolean(ranks.riposte || ranks.steelResistance);
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" size="sm" className="min-h-10 px-2" variant="ghost"><BookOpen aria-hidden />Pasywy</Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Pasywy</SheetTitle>
          <SheetDescription>Atuty z karty postaci i warunki ich użycia.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {(hasConditional || reminders.length > 0) && (
            <section className="space-y-2">
              <h2 className="font-semibold">Pamiętaj w walce</h2>
              {hasConditional && <ConditionalPerks {...ranks} manual />}
              {reminders.map(perk => (
                <p key={perk.id} className="rounded-lg border p-3 text-sm">
                  <strong>{perk.name} {perk.grade}</strong> · {perk.description} Rozlicz premię ręcznie.
                </p>
              ))}
            </section>
          )}
          {automatic.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">Rozliczane automatycznie</h2>
              {automatic.map(perk => (
                <p key={perk.id} className="rounded-lg bg-muted p-3 text-sm">
                  <strong>{perk.name} {perk.grade}</strong> · {perk.description}
                  <span className="mt-1 block text-muted-foreground">Zaznacz „Broń do walki wręcz” w ofensywie. Karta doliczy dodatkową kość za dublet.</span>
                </p>
              ))}
            </section>
          )}
          <PerksList perks={remaining} title="Pozostałe atuty" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
