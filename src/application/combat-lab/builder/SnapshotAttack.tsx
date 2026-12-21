import { WeaponFocusBreakdown } from "@/application/common/combat/WeaponFocusBreakdown";
import type { Offense } from "@/domain/characters/combat/Offense";
import { toDamageOffenseString, toOffenseString } from "@/domain/characters/combat/Offense";
import { selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";

export function formatSnapshotAttack(offense: Offense): string
{
  return [
    toOffenseString(offense.leadingWeapon),
    offense.secondaryWeapon && toOffenseString(offense.secondaryWeapon),
    toDamageOffenseString(offense.damageBonus),
    offense.additionalDamageBonus && toDamageOffenseString(offense.additionalDamageBonus),
  ].filter((part): part is string => !!part)
    .map((part, index) => index > 0 && !/^[+-]/.test(part) ? "+ " + part : part)
    .join(" ") || "—";
}

export function SnapshotPerks({ snapshot }: { snapshot: CombatantSnapshot })
{
  const perks = snapshot.warriorPerks;
  if (!perks) return null;
  const offense = selectDefaultOffense(snapshot);
  const focused = !!offense && perks.focusOffenseId === offense.id && snapshot.attackKind !== "rangedMagic";
  const dice = offense ? offense.leadingWeapon.amount + (offense.secondaryWeapon?.amount ?? 0) : 0;
  return (
    <div className="space-y-1 text-xs">
      {perks.greaterFencing > 0 && (
        <p>Większy Fechtunek {perks.greaterFencing} · ujęty w bazowym Fechtunku na karcie.</p>
      )}
      {perks.weaponFocus > 0 && offense && snapshot.attackKind !== "rangedMagic" && (
        <>
          <p>Skupienie na Broni {perks.weaponFocus} · {focused
            ? `doliczono +${perks.weaponFocus} na kość broni (łącznie +${dice * perks.weaponFocus} przed zmianą liczby kości).`
            : "premia wliczona w profil."}</p>
          <WeaponFocusBreakdown leading={offense.leadingWeapon} secondary={offense.secondaryWeapon} grade={perks.weaponFocus} applied={focused} />
        </>
      )}
    </div>
  );
}
