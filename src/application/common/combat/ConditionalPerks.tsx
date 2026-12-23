import type { EventPerks } from "@/domain/characters/combat/complexRules";

export function ConditionalPerks({ riposte, steelResistance, manual = false }: EventPerks & { manual?: boolean })
{
  if (!riposte && !steelResistance) return null;

  return (
    <section aria-label="Atuty warunkowe" className="space-y-1 rounded-md border p-2 text-xs">
      {riposte && (
        <p><strong>Riposta {riposte}</strong> · po przegranym teście Fechtunku wymuszonym przez przeciwnika
          dodaje +{riposte} do każdego trafienia fizycznego przeciw niemu w następnej własnej turze.
          Wygasa z końcem tej tury, także gdy ją utracisz.</p>
      )}
      {steelResistance && (
        <p><strong>Stalowy Opór {steelResistance}</strong> · po wygranym teście Siły wymuszonym przez przeciwnika
          daje +{steelResistance} redukcji przeciw jego najbliższemu atakowi podlegającemu redukcji, w tym atakowi tarczą, ostrzałowi i magii.
          Odlicz premię po odporności, przed pozostałymi warstwami obrony. Zużywa się także przy pudle.</p>
      )}
      <p className="text-muted-foreground">Remis nie uruchamia atutu. Ponowna aktywacja odświeża premię bez kumulacji.</p>
      <p className="text-muted-foreground">{manual
        ? "Rozlicz premię ręcznie po spełnieniu warunku, jeśli nie jest już ujęta w wyniku."
        : "Premie warunkowe pojawią się w pojedynku po spełnieniu warunku."}</p>
    </section>
  );
}
