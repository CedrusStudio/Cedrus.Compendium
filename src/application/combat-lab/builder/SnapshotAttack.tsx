import { WeaponFocusBreakdown } from "@/application/common/combat/WeaponFocusBreakdown";
export { formatCombatOffense as formatSnapshotAttack } from "@/application/common/combat/CombatProfileBreakdown";
import { selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";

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
