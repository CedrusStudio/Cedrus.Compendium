"use client";

/**
 * Pick a real character for a simulation: search + select, choose the attack
 * mode, and toggle which of the character's buff profiles are active FOR THIS
 * RUN (per-simulation buffs, point 6). Controlled via `value` / `onChange`.
 */

import { useId, useMemo, useState } from "react";
import { emptyUlid } from "@/common/global/pagination";
import { useSearchCharactersSummary } from "@/application/characters/hooks/useSearchCharactersSummary";
import { useCharacterById } from "@/application/combat-lab/hooks/useCharacterById";
import { usePowerSpecifications } from "@/application/combat-lab/hooks/usePowerSpecifications";
import { ModeSelector } from "@/application/combat-lab/builder/ModeSelector";
import { StanceRepertoireSelector } from "@/application/combat-lab/builder/StanceRepertoireSelector";
import {
  buildSnapshotFromSelection,
  duelCardAbilities,
  createSelection,
  createTempBuff,
  TEMP_BUFF_LABELS,
  validPerfectionPrimary,
  validPerfectionStance,
  type CombatantSelection,
  type TempBuffKind,
} from "@/application/combat-lab/builder/combatantSelection";
import { selectDefaultDefense, selectDefaultOffense, type AttackKind } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { isGraspingClaws } from "@/domain/combat-lab/engine/graspingClaws";
import { defensiveMartialRank, unarmedBaseDice } from "@/domain/combat-lab/engine/unarmed";
import { recordedBalance } from "@/domain/combat-lab/engine/balance";
import { BalancePicker } from "./BalancePicker";
import { AssassinChoices } from "./AssassinChoices";
import { AdvancedShotChoices } from "./AdvancedShotChoices";
import { CombatantPreflight } from "./CombatantPreflight";
import { PerfectionStanceSelector } from "./PerfectionStanceSelector";
import { attackKindLabels, CombatantEquipmentChoices, CombatantProfilePanel } from "./CombatantProfilePanel";
import { reviewCombatantProfile } from "./combatantProfileReview";
import { profileAttackSelection } from "./combatantProfileChoices";
import type { DamageOffense } from "@/domain/characters/combat/Offense";
import { canFocusOffense, readWarriorPerks } from "@/domain/characters/combat/warriorPerks";
import { flattenEffects, type Effect } from "@/domain/combat-lab/effects/Effect";
import { Card, CardContent, CardHeader, CardTitle } from "@/common/components/ui/card";
import { Input } from "@/common/components/ui/input";
import { Button } from "@/common/components/ui/button";
import { Checkbox } from "@/common/components/ui/checkbox";
import { Label } from "@/common/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/common/components/ui/select";

const KNIGHT_WEAPONS = {
  auto: "Automatycznie (najlepsza kość)",
  leadingWeapon: "Broń główna",
  secondaryWeapon: "Broń dodatkowa",
} as const;

function hasDice(pool: DamageOffense | undefined): boolean
{
  return !!pool && pool.amount > 0 && pool.grade > 0;
}

export type CombatantPickerProps =
{
  title: string;
  value: CombatantSelection | null;
  onChange: (selection: CombatantSelection | null) => void;
  addAction?: { label: string; onAdd: (selection: CombatantSelection) => void };
};

export function CombatantPicker({ title, value, onChange, addAction }: CombatantPickerProps)
{
  const [search, setSearch] = useState("");
  const devilPoolId = useId();
  const deflectedWeaponId = useId();
  const knightWeaponId = useId();
  const gloveGuardId = useId();
  const unarmedHelpId = useId();
  const unarmedAdvantageId = useId();
  const focusId = useId();
  const clawsId = useId();
  const attackKindId = useId();
  const offenseProfileId = useId();
  const defenseProfileId = useId();
  const [tempKind, setTempKind] = useState<TempBuffKind>("damage");
  const [tempValue, setTempValue] = useState(1);
  const { characters } = useSearchCharactersSummary(search, emptyUlid);
  const { character: loadedCharacter, isError, isSuccess, refetch } = useCharacterById(value?.characterId);
  const character = useMemo(() => loadedCharacter && duelCardAbilities(loadedCharacter), [loadedCharacter]);
  const { specifications, isLoading: isLoadingPowers } = usePowerSpecifications(character);
  const resolvedSelection = value && { ...value, powerSpecifications: specifications };
  const preview = resolvedSelection && loadedCharacter?.id === resolvedSelection.characterId
    ? buildSnapshotFromSelection(loadedCharacter, resolvedSelection)
    : undefined;
  const perfectionPrimary = validPerfectionPrimary(value?.stance, value?.state) &&
    preview?.maneuvers.some(({ warrior }) => warrior === "perfection") ? value.stance : undefined;
  const loadingSpells = isLoadingPowers && character?.powers.some(power => power.powerSpecificationId && power.spells.length > 0);
  const profileReview = character && preview && value ? reviewCombatantProfile(character, preview, value) : null;
  const requiresNoShield = (effects: Effect[]) =>
    flattenEffects(effects).some(effect => effect.type === "stat" && effect.requiresNoShield);
  const hasKnightlyMove = preview?.maneuvers.some(({ warrior }) => warrior === "knightlyMove");
  const requiresUnshielded = [value?.state, value?.stance, preview?.perfectionStance, ...(value?.stanceRepertoire ?? [])]
    .some(mode => mode && Object.values(mode.variantsByGrade).some(requiresNoShield))
    || (character?.maneuvers.some(m => m.simulatable !== false && requiresNoShield(m.effects ?? [])) ?? false);
  const focusGrade = readWarriorPerks(character?.perks ?? []).weaponFocus;
  const offense = character?.offenses.find(o => o.id === value?.offenseId)
    ?? (character ? selectDefaultOffense(character) : undefined);
  const offenseId = offense?.id;
  const selectableOffenses = character?.offenses.filter(profile => canFocusOffense(character.offenses, profile.id)) ?? [];
  const selectableDefenses = character?.defenses.filter(profile =>
    profile.id && character.defenses.filter(candidate => candidate.id === profile.id).length === 1) ?? [];
  const hasUniqueOffense = canFocusOffense(character?.offenses ?? [], offenseId);
  const hasMeleeOffense = value?.attackKind === "melee" && character?.id === value.characterId && hasUniqueOffense;
  const showClawsChoice = hasMeleeOffense && character?.maneuvers.some(isGraspingClaws);
  const isUnarmed = hasMeleeOffense && !!offenseId && value?.offenseId === offenseId && value.unarmedOffenseId === offenseId;
  const defensiveRank = isUnarmed ? defensiveMartialRank(character?.perks ?? []) : 0;
  const hasLeadingWeapon = hasDice(offense?.leadingWeapon);
  const hasSecondaryWeapon = hasDice(offense?.secondaryWeapon);
  const hasWeaponDice = hasLeadingWeapon || hasSecondaryWeapon;
  const hasDamageDice = hasDice(offense?.damageBonus) || hasDice(offense?.additionalDamageBonus);
  const resolvedOffense = preview && selectDefaultOffense(preview);
  const showDevilPool = hasUniqueOffense && resolvedOffense?.id === offenseId && value?.attackKind !== "rangedMagic" &&
    preview?.maneuvers.some(({ warrior }) => warrior === "devilPunishment") &&
    hasDice(resolvedOffense?.damageBonus) && hasDice(resolvedOffense?.additionalDamageBonus);
  const showKnightWeapon = hasMeleeOffense && !isUnarmed && hasKnightlyMove && hasLeadingWeapon && hasSecondaryWeapon;
  const knightWeapon = value?.offenseId === offenseId && value?.knightWeapon?.offenseId === offenseId
    ? value?.knightWeapon?.weapon : undefined;

  // Powers that have castable spells AND a specification offering >1 offense —
  // only these need a PowerOffense choice.
  const spellPowers = (character?.powers ?? []).filter(p =>
    p.spells.length > 0 && (specifications[p.powerSpecificationId]?.offenses.length ?? 0) > 1);

  const changeAttackProfile = (change: { attackKind?: AttackKind; offenseId?: string; unarmedOffenseId?: string }) =>
  {
    if (!value) return;
    onChange({
      ...value, focusOffenseId: undefined, clawsOffenseId: undefined,
      unarmedOffenseId: undefined, unarmedAdvantage: undefined, knightWeapon: undefined, deflectedWeapon: undefined, devilPool: undefined, gloveGuard: undefined,
      advancedShots: undefined, assassinDice: undefined,
      addMartialParry: undefined, addMartialDamage: undefined, defensiveMartialMissing: undefined,
      ...change,
    });
  };

  const setSpellOffense = (powerId: string, index: number) =>
  {
    if (!value) return;
    onChange({ ...value, spellOffenseSelection: { ...value.spellOffenseSelection, [powerId]: index } });
  };

  const changeModes = (change: Pick<CombatantSelection, "stance" | "state">) =>
  {
    if (!value) return;
    const next = { ...value, ...change };
    if (!validPerfectionStance(next.perfectionStance, next.stance, next.state)) next.perfectionStance = undefined;
    onChange(next);
  };

  const toggleBuff = (profileId: string, checked: boolean) =>
  {
    if (!value) return;
    const active = new Set(value.activeBuffProfileIds);
    if (checked) active.add(profileId);
    else active.delete(profileId);
    onChange({ ...value, activeBuffProfileIds: [...active] });
  };

  const addTempBuff = () =>
  {
    if (!value || tempValue === 0) return;
    onChange({ ...value, extraBuffProfiles: [...value.extraBuffProfiles, createTempBuff(tempKind, tempValue)] });
  };

  const removeTempBuff = (id: string) =>
  {
    if (!value) return;
    onChange({ ...value, extraBuffProfiles: value.extraBuffProfiles.filter(p => p.id !== id) });
  };

  return (
    <Card className="min-w-0 w-full sm:flex-1 sm:min-w-[280px]">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!value && (
          <>
            <Input placeholder="Szukaj postaci…" value={search} onChange={e => setSearch(e.target.value)} />
            <div className="max-h-48 overflow-y-auto rounded border">
              {characters.length === 0 && (
                <p className="px-3 py-2 text-sm text-muted-foreground">Brak wyników.</p>
              )}
              {characters.map(c => (
                <button
                  key={c.id}
                  type="button"
                  className="block w-full px-3 py-1.5 text-left text-sm hover:bg-muted/60"
                  onClick={() => onChange(createSelection(c.id, c.name))}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </>
        )}

        {value && (
          <>
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-words font-medium">{value.characterName}</span>
              <Button variant="ghost" size="sm" onClick={() => onChange(null)}>Zmień</Button>
            </div>

            <div className="flex flex-col gap-1">
              <Label htmlFor={attackKindId} className="text-xs text-muted-foreground">Rodzaj ataku</Label>
              <Select
                value={value.attackKind}
                onValueChange={(kind) => changeAttackProfile({ attackKind: kind as AttackKind })}
              >
                <SelectTrigger id={attackKindId}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(attackKindLabels) as AttackKind[]).map(kind => (
                    <SelectItem key={kind} value={kind}>{attackKindLabels[kind]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectableOffenses.some(profile => profile.id !== offenseId) && (
              <div className="flex flex-col gap-1">
                <Label htmlFor={offenseProfileId} className="text-xs text-muted-foreground">Ofensywa</Label>
                <Select
                  value={offenseId}
                  onValueChange={(id) => changeAttackProfile({ offenseId: id })}
                >
                  <SelectTrigger id={offenseProfileId}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {selectableOffenses.map(o => (
                      <SelectItem key={o.id} value={o.id}>{o.name || "Ofensywa"}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {preview && hasUniqueOffense && offenseId && (
              <AssassinChoices snapshot={preview}
                onChange={profile => onChange({ ...value, assassinDice: { offenseId, profile } })} />
            )}

            {preview && hasUniqueOffense && offenseId && (
              <AdvancedShotChoices snapshot={preview}
                onChange={profile => onChange({ ...value, advancedShots: { offenseId, profile } })} />
            )}

            {preview && selectableDefenses.some(profile => profile.id !== selectDefaultDefense(preview)?.id) && (
              <div className="flex flex-col gap-1">
                <Label htmlFor={defenseProfileId} className="text-xs text-muted-foreground">Obrona</Label>
                <Select
                  value={selectDefaultDefense(preview)?.id}
                  onValueChange={(id) => onChange({ ...value, defenseId: id, gloveGuard: undefined, addMartialParry: undefined, defensiveMartialMissing: undefined })}
                >
                  <SelectTrigger id={defenseProfileId}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {selectableDefenses.map(d => (
                      <SelectItem key={d.id} value={d.id}>{d.name || "Obrona"}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {preview && profileReview && (
              <CombatantProfilePanel snapshot={preview} review={profileReview} onSuggest={({ kind, offenseId }) =>
                changeAttackProfile(profileAttackSelection(kind, offenseId))}>
                <CombatantEquipmentChoices review={profileReview} requiresUnshielded={requiresUnshielded}
                  usesShield={value.usesShield} usesHeavyArmor={value.usesHeavyArmor}
                  onChange={choice => onChange({ ...value, ...choice })} />
                {preview.maneuvers.some(({ warrior }) => warrior === "gloveGuard") && (
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={gloveGuardId} className="text-xs text-muted-foreground">Chwyt:Blokada · rękawica na drugiej ręce</Label>
                    <Select
                      value={preview.gloveGuard ?? "none"}
                      onValueChange={trait => onChange({
                        ...value,
                        offenseId,
                        gloveGuard: trait === "strength" || trait === "dexterity"
                          ? { offenseId, defenseId: value.defenseId, attackKind: value.attackKind, trait }
                          : undefined,
                      })}
                    >
                      <SelectTrigger id={gloveGuardId}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Bez rękawicy</SelectItem>
                        <SelectItem value="strength">Rękawica · Siła</SelectItem>
                        <SelectItem value="dexterity">Rękawica · Zręczność</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {addAction && resolvedSelection && (
                  <Button type="button" size="sm" variant="outline" disabled={loadingSpells}
                    onClick={() => addAction.onAdd(resolvedSelection)}>
                    {loadingSpells ? "Wczytuję ofensywy zaklęć…" : addAction.label}
                  </Button>
                )}
              </CombatantProfilePanel>
            )}
            {!preview && (isError || isSuccess ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <p role="status">Karta postaci jest niedostępna.</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>Wczytaj ponownie</Button>
              </div>
            ) : <p role="status" className="text-sm text-muted-foreground">Wczytuję profil postaci…</p>)}

            {hasMeleeOffense && offenseId && (
              <div className="space-y-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={isUnarmed}
                    aria-describedby={isUnarmed ? unarmedHelpId : undefined}
                    onCheckedChange={checked => onChange({
                      ...value,
                      offenseId,
                      unarmedOffenseId: checked === true ? offenseId : undefined,
                      focusOffenseId: undefined,
                      unarmedAdvantage: undefined,
                      assassinDice: undefined, knightWeapon: undefined, deflectedWeapon: undefined, devilPool: undefined, gloveGuard: undefined,
                      addMartialParry: undefined,
                      addMartialDamage: undefined,
                      defensiveMartialMissing: undefined,
                    })}
                  />
                  Atakuje bez broni
                </label>
                {isUnarmed && (
                  <>
                    <p id={unarmedHelpId} className="text-xs text-muted-foreground">
                      Deklaracja dotyczy tylko wybranej ofensywy. Lab zachowuje wpisane parowanie i stałe premie.
                      {focusGrade > 0 && " Lab nie dolicza Skupienia na Broni. Sprawdź, czy premia pięści na karcie nie zawiera już tego atutu."}
                      {defensiveRank > 0 && (value.defensiveMartialMissing
                        ? ` Przeciw atakom bez broni Lab doliczy ${defensiveRank} do parowania.`
                        : ` Lab zakłada, że premia obronna jest już wpisana. Przeciw uzbrojonemu odejmie ${defensiveRank} od parowania.`)}
                    </p>
                    {offense && unarmedBaseDice(offense) > 0 && (
                      <p role="status" className="text-xs text-amber-800 dark:text-amber-300">
                        Bez broni Lab pomija bazowe kości obrażeń ({unarmedBaseDice(offense)}).
                        Zostają stałe premie i kości przyznane przez efekty.
                      </p>
                    )}
                    <details className="space-y-1">
                      <summary className="cursor-pointer text-xs text-muted-foreground">Premie Walki Wręcz</summary>
                      <p className="text-xs text-muted-foreground">
                        Zaznacz tylko premie, których brakuje w wybranych profilach.
                      </p>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={value.addMartialParry === true}
                          onCheckedChange={checked => onChange({ ...value, addMartialParry: checked === true ? true : undefined })}
                        />
                        Dolicz Walkę Wręcz do parowania
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={value.addMartialDamage === true}
                          onCheckedChange={checked => onChange({ ...value, addMartialDamage: checked === true ? true : undefined })}
                        />
                        Dolicz Walkę Wręcz do obrażeń
                      </label>
                      {defensiveRank > 0 && (
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={value.defensiveMartialMissing === true}
                            onCheckedChange={checked => onChange({ ...value, defensiveMartialMissing: checked === true ? true : undefined })}
                          />
                          Dolicz premię Defensywnej walki wręcz przeciw nieuzbrojonemu (+{defensiveRank})
                        </label>
                      )}
                    </details>
                  </>
                )}
              </div>
            )}

            {hasMeleeOffense && !isUnarmed && (hasWeaponDice || hasDamageDice) && offenseId && (
              <details className="space-y-1">
                <summary className="cursor-pointer text-xs text-muted-foreground">Premia przeciw nieuzbrojonemu</summary>
                <Label htmlFor={unarmedAdvantageId} className="sr-only">Dodatkowa kość przeciw nieuzbrojonemu</Label>
                <Select
                  value={value.offenseId === offenseId ? value.unarmedAdvantage ?? "auto" : "auto"}
                  onValueChange={(bonus) => onChange({
                    ...value,
                    offenseId,
                    unarmedAdvantage: bonus === "weapon" || bonus === "damage" ? bonus : undefined,
                  })}
                >
                  <SelectTrigger id={unarmedAdvantageId}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Automatycznie (najlepsza kość)</SelectItem>
                    <SelectItem value="weapon" disabled={!hasWeaponDice}>Kość broni</SelectItem>
                    <SelectItem value="damage" disabled={!hasDamageDice}>Kość obrażeń</SelectItem>
                  </SelectContent>
                </Select>
              </details>
            )}

            {showDevilPool && offenseId && resolvedOffense?.additionalDamageBonus && (
              <div className="flex flex-col gap-1">
                <Label htmlFor={devilPoolId} className="text-xs text-muted-foreground">Kość dla Diabelskiej Kaźni</Label>
                <Select
                  value={value.devilPool?.offenseId === offenseId ? value.devilPool.pool : "damageBonus"}
                  onValueChange={pool => {
                    if (pool === "damageBonus" || pool === "additionalDamageBonus")
                      onChange({ ...value, offenseId, devilPool: { offenseId, pool } });
                  }}
                >
                  <SelectTrigger id={devilPoolId}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="damageBonus">Podstawowa · k{resolvedOffense.damageBonus.grade * 2}{resolvedOffense.damageBonus.isPhantom && " widmowa"}</SelectItem>
                    <SelectItem value="additionalDamageBonus">Dodatkowa · k{resolvedOffense.additionalDamageBonus.grade * 2}{resolvedOffense.additionalDamageBonus.isPhantom && " widmowa"}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {hasUniqueOffense && offenseId && value.attackKind !== "rangedMagic" && hasLeadingWeapon && hasSecondaryWeapon && (
              <div className="flex flex-col gap-1">
                <Label htmlFor={deflectedWeaponId} className="text-xs text-muted-foreground">Kość tracona przy Zbiciu Ciosu</Label>
                <Select
                  value={value.deflectedWeapon?.offenseId === offenseId ? value.deflectedWeapon.weapon : "auto"}
                  onValueChange={weapon => onChange({
                    ...value, offenseId,
                    deflectedWeapon: weapon === "leadingWeapon" || weapon === "secondaryWeapon" ? { offenseId, weapon } : undefined,
                  })}
                >
                  <SelectTrigger id={deflectedWeaponId}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Automatycznie (najmniejsza oczekiwana strata)</SelectItem>
                    <SelectItem value="leadingWeapon">Broń główna</SelectItem>
                    <SelectItem value="secondaryWeapon">Broń dodatkowa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {showKnightWeapon && offenseId && (
              <div className="flex flex-col gap-1">
                <Label htmlFor={knightWeaponId} className="text-xs text-muted-foreground">Broń dla Rycerskiego Ruchu</Label>
                <Select
                  value={knightWeapon ?? "auto"}
                  onValueChange={(weapon) => onChange({
                    ...value,
                    offenseId,
                    knightWeapon: weapon === "leadingWeapon" || weapon === "secondaryWeapon" ? { offenseId, weapon } : undefined,
                  })}
                >
                  <SelectTrigger id={knightWeaponId}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(KNIGHT_WEAPONS).map(([id, label]) => (
                      <SelectItem key={id} value={id}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {!isUnarmed && focusGrade > 0 && offenseId && value.attackKind !== "rangedMagic" && (
              <div className="space-y-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    aria-describedby={focusId}
                    disabled={!hasUniqueOffense}
                    checked={hasUniqueOffense && (!value.offenseId || value.offenseId === offenseId) && value.focusOffenseId === offenseId}
                    onCheckedChange={checked => onChange({ ...value, offenseId, focusOffenseId: checked === true ? offenseId : undefined })}
                  />
                  Dolicz Skupienie na Broni (+{focusGrade} na kość broni)
                </label>
                <p id={focusId} className="text-xs text-muted-foreground">
                  {hasUniqueOffense
                    ? "Tylko dla wybranego ataku w tej symulacji. Jeśli premia jest już w profilu, pozostaw pole puste."
                    : "Profile ataku mają ten sam identyfikator. Nie można przypisać dodatkowej premii."}
                </p>
              </div>
            )}

            {showClawsChoice && offenseId && (
              <div className="space-y-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    aria-describedby={clawsId}
                    checked={(!value.offenseId || value.offenseId === offenseId) && value.clawsOffenseId === offenseId}
                    onCheckedChange={checked => onChange({ ...value, offenseId, clawsOffenseId: checked === true ? offenseId : undefined })}
                  />
                  Używam szponów
                </label>
                <p id={clawsId} className="text-xs text-muted-foreground">
                  Do ciosu dolicz po 1 za każdą kość broni i obrażeń obu profili po niewrażliwości i oszołomieniu.
                  Wlicz widmowe, pomiń chwilowe dodatki. Reakcja i odporność działają raz na cały cios.
                </p>
              </div>
            )}

            {character?.id === value.characterId && !recordedBalance(character.talents) && (
              <BalancePicker bonus={value.balanceBonusOverride}
                onChange={balanceBonusOverride => onChange({ ...value, balanceBonusOverride })} />
            )}

            <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
              Redukcja obrażeń krytycznych
              <Input type="number" min={0} step={1} className="w-20" placeholder="0"
                value={value.criticalReduction ?? ""}
                onChange={event => {
                  const n = event.target.valueAsNumber;
                  onChange({ ...value, criticalReduction: Number.isSafeInteger(n) && n >= 0 ? n : undefined });
                }} />
            </label>

            {spellPowers.map(power =>
            {
              const spec = specifications[power.powerSpecificationId]!;
              const current = value.spellOffenseSelection?.[power.id] ?? 0;
              return (
                <div key={power.id} className="flex flex-col gap-1">
                  <Label className="text-xs text-muted-foreground">Ofensywa zaklęć: {power.name}</Label>
                  <Select value={String(current)} onValueChange={(v) => setSpellOffense(power.id, Number(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {spec.offenses.map((o, i) => (
                        <SelectItem key={i} value={String(i)}>{o.description || `Ofensywa ${i + 1}`}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            })}

            <ModeSelector kind="stance" value={value.stance} onChange={(stance) => changeModes({ stance })} ownModes={character?.stances.map(s => ({ name: s.name, grade: s.grade }))} />
            {(value.stance || value.state || value.stanceRepertoire?.length) ? (
              <p className="text-xs text-muted-foreground">
                Aby rozliczyć premię po wejściu w tryb i po jego zakończeniu, wybierz profile bazowe bez premii tego trybu.
              </p>
            ) : null}
            <StanceRepertoireSelector
              active={value.stance}
              value={value.stanceRepertoire ?? []}
              onChange={(stanceRepertoire) => onChange({ ...value, stanceRepertoire })}
            />
            <ModeSelector kind="state" value={value.state} onChange={(state) => changeModes({ state })} ownModes={character?.states.map(s => ({ name: s.name, grade: s.grade }))} />
            {perfectionPrimary && (
              <PerfectionStanceSelector primary={perfectionPrimary} state={value.state} value={value.perfectionStance}
                onChange={perfectionStance => onChange({ ...value, perfectionStance })} />
            )}

            {character && character.buffProfiles.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs text-muted-foreground">Profile postaci na symulację</Label>
                {character.buffProfiles.map(profile => (
                  <label key={profile.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={value.activeBuffProfileIds.includes(profile.id)}
                      onCheckedChange={(checked) => toggleBuff(profile.id, checked === true)}
                    />
                    {profile.name}
                  </label>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-muted-foreground">Tymczasowe wzmocnienia (na symulację)</Label>
              {value.extraBuffProfiles.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {value.extraBuffProfiles.map(profile => (
                    <li key={profile.id} className="flex items-center justify-between rounded border px-2 py-1 text-sm">
                      <span>{profile.name}</span>
                      <Button variant="ghost" size="sm" onClick={() => removeTempBuff(profile.id)} aria-label="Usuń wzmocnienie">×</Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-end gap-2">
                <Select value={tempKind} onValueChange={(k) => setTempKind(k as TempBuffKind)}>
                  <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TEMP_BUFF_LABELS) as TempBuffKind[]).map(kind => (
                      <SelectItem key={kind} value={kind}>{TEMP_BUFF_LABELS[kind]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  className="w-20"
                  value={tempValue}
                  onChange={e => setTempValue(Number(e.target.value) || 0)}
                  aria-label="Wartość wzmocnienia"
                />
                <Button variant="outline" size="sm" onClick={addTempBuff}>Dodaj</Button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-muted-foreground">Startowa pula zasobów (na symulację)</Label>
              <div className="flex items-end gap-2">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">esencja</Label>
                  <Input
                    type="number"
                    className="w-20"
                    min={0}
                    placeholder="0"
                    value={value.startingResources?.essence ?? ""}
                    onChange={e => onChange({ ...value, startingResources: { ...value.startingResources, essence: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value) || 0) } })}
                    aria-label="Startowa esencja"
                  />
                  <p className="text-xs text-muted-foreground">
                    Domyślnie 0. Czary i Diabelska Egida korzystają z tej samej puli.
                  </p>
                </div>
              </div>
            </div>
            {preview && <CombatantPreflight snapshot={preview} membership={loadedCharacter?.duelMembership}
              pendingPerfectionVariant={validPerfectionStance(value.perfectionStance, perfectionPrimary, value.state) &&
                value.perfectionStance.review?.support === "manual"} />}
          </>
        )}
      </CardContent>
    </Card>
  );
}
