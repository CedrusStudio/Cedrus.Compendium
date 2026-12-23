import { useId, type ReactNode } from "react";
import { Button } from "@/common/components/ui/button";
import { Checkbox } from "@/common/components/ui/checkbox";
import { Label } from "@/common/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/common/components/ui/radio-group";
import { selectDefaultDefense, selectDefaultOffense, type AttackKind, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { isUnarmedAttack } from "@/domain/combat-lab/engine/unarmed";
import type { CombatantProfileReview as ProfileReview } from "./combatantProfileReview";

export const attackKindLabels: Record<AttackKind, string> = {
  melee: "Zwarcie",
  rangedPhysical: "Dystans fizyczny (łuk/kusza)",
  rangedMagic: "Dystans magiczny",
};

const shieldAnswers = [
  { id: "unknown", label: "Bez deklaracji", usesShield: undefined },
  { id: "shield", label: "Używa tarczy", usesShield: true },
  { id: "no-shield", label: "Nie używa tarczy", usesShield: false },
] as const;

function declaration(value: boolean | undefined): string
{
  return value === undefined ? "bez deklaracji" : value ? "używa" : "nie używa";
}

export function CombatantDeclarations({ snapshot }: { snapshot: CombatantSnapshot })
{
  const attack = isUnarmedAttack(snapshot) ? "Zwarcie bez broni" : attackKindLabels[snapshot.attackKind];
  return (
    <dl className="flex flex-wrap gap-x-3 gap-y-1">
      <div className="flex gap-1"><dt className="text-muted-foreground">Atak</dt><dd>{attack}</dd></div>
      <div className="flex gap-1"><dt className="text-muted-foreground">Tarcza</dt><dd>{declaration(snapshot.usesShield)}</dd></div>
      <div className="flex gap-1"><dt className="text-muted-foreground">Ciężka zbroja</dt><dd>{declaration(snapshot.usesHeavyArmor)}</dd></div>
    </dl>
  );
}

export function ProfileReviewNotes({ review }: { review: ProfileReview })
{
  return (
    <>
      {review.warnings.length > 0 && (
        <ul className="list-disc space-y-1 pl-4 text-amber-900 dark:text-amber-200">
          {review.warnings.map((message, index) => <li key={index}>{message}</li>)}
        </ul>
      )}
      {review.details.length > 0 && (
        <details>
          <summary className="min-h-8 cursor-pointer font-medium">Sprzęt i zapisane premie</summary>
          <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
            {review.details.map(message => <li key={message}>{message}</li>)}
          </ul>
        </details>
      )}
    </>
  );
}

export function CombatantEquipmentChoices({ review, requiresUnshielded, usesShield, usesHeavyArmor, onChange }: {
  review: ProfileReview;
  requiresUnshielded: boolean;
  usesShield?: boolean;
  usesHeavyArmor?: boolean;
  onChange: (choice: { usesShield?: boolean; usesHeavyArmor?: boolean }) => void;
})
{
  const shieldId = useId();
  const shieldAnswer = shieldAnswers.find(answer => answer.usesShield === usesShield);
  const { shieldManeuvers } = review;
  const shieldHelp = shieldManeuvers.length > 0 || requiresUnshielded;
  return (
    <>
      {(review.showShieldChoice || requiresUnshielded) && (
        <div className="space-y-1">
          <p id={shieldId} className="text-sm font-medium">Czy postać używa tarczy w tej walce?</p>
          {shieldHelp && (
            <p id={shieldId + "-help"} className="text-xs text-muted-foreground">
              {shieldManeuvers.length === 1 && `${shieldManeuvers[0]} działa po wybraniu „Używa tarczy”. `}
              {shieldManeuvers.length > 1 && `${shieldManeuvers.join(", ")} działają po wybraniu „Używa tarczy”. `}
              {requiresUnshielded && "Efekt wymagający walki bez tarczy działa tylko po wybraniu „Nie używa tarczy”."}
            </p>
          )}
          <RadioGroup className="flex flex-wrap gap-2" aria-labelledby={shieldId}
            aria-describedby={shieldHelp ? shieldId + "-help" : undefined} value={shieldAnswer?.id ?? "unknown"}
            onValueChange={(id) => {
              const answer = shieldAnswers.find(answer => answer.id === id);
              if (answer) onChange({ usesShield: answer.usesShield });
            }}>
            {shieldAnswers.map(({ id, label }) => (
              <div className="flex min-h-8 items-center gap-2" key={id}>
                <RadioGroupItem id={shieldId + "-" + id} value={id} />
                <Label htmlFor={shieldId + "-" + id} className="text-xs">{label}</Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      )}
      {review.showHeavyArmorChoice && (
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <Checkbox checked={usesHeavyArmor === true}
            onCheckedChange={checked => onChange({ usesHeavyArmor: checked === true ? true : undefined })} />
          Używa ciężkiej zbroi
        </label>
      )}
    </>
  );
}

export function CombatantProfilePanel({ snapshot, review, onSuggest, children }: {
  snapshot: CombatantSnapshot;
  review: ProfileReview;
  onSuggest: (suggestion: ProfileReview["suggestions"][number]) => void;
  children?: ReactNode;
})
{
  const offense = selectDefaultOffense(snapshot);
  const defense = selectDefaultDefense(snapshot);
  return (
    <section aria-label={`Sprawdź profil · ${snapshot.name}`}
      className="min-w-0 space-y-2 rounded-md border bg-muted/30 p-3 text-xs [overflow-wrap:anywhere]">
      <h4 className="text-sm font-semibold">Sprawdź profil do tej walki</h4>
      <div aria-live="polite" className="space-y-2">
        <CombatantDeclarations snapshot={snapshot} />
        <p>Ofensywa <strong>{offense ? offense.name || "bez nazwy" : "brak"}</strong>
          {" · "}Obrona <strong>{defense ? defense.name || "bez nazwy" : "brak"}</strong></p>
        <ProfileReviewNotes review={review} />
      </div>
      {review.suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {review.suggestions.map(suggestion => (
            <Button key={suggestion.kind} type="button" size="sm" variant="outline"
              className="h-auto min-h-9 min-w-0 max-w-full whitespace-normal text-left"
              onClick={() => onSuggest(suggestion)}>
              {suggestion.kind === "rangedPhysical" ? "Wybierz fizyczny strzał" : "Wybierz atak bez broni"}
              {suggestion.offenseName && ` · ${suggestion.offenseName}`}
            </Button>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}
