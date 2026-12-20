"use client";

import { useState } from 'react';
import { useOwnedDialogFocus } from './useOwnedDialogFocus';
import { toast } from 'sonner';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Button } from '@/ui/button';
import { Badge } from '@/ui/badge';
import { Input } from '@/ui/input';
import { Textarea } from '@/ui/textarea';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/ui/dialog';
import { displayedText as t } from '@/common/translations';
import { typedZodResolver } from '@/common/global/validation';
import { CreateDefaultPower, allowedPowerTypes, type Power } from '@/domain/characters/combat/Power';
import type { PowerMembershipSnapshot } from '@/domain/characters/characterMembership';
import { powerSchema } from '@/persistence/schemas/characters/combat/powerSchema';
import type { CharacterScope } from './CompendiumCharacterScopeProvider';
import { powerChoice } from './powerChoice';

type PowerPanel = { expectedPowers: PowerMembershipSnapshot[]; draft: Power; removing?: Power };

export function CharacterPowerAction({ scope, specId, name }: { scope: CharacterScope; specId: string; name: string }) {
  const { trigger, onOpenAutoFocus, onCloseAutoFocus, trackRemoval } = useOwnedDialogFocus(scope.onlyOwned);
  const character = scope.character!;
  const [panel, setPanel] = useState<PowerPanel>();
  const original = character.membershipSnapshot?.powers;
  const instances = character.powers.filter(power => power.powerSpecificationId === specId);
  const pending = scope.pendingCharacterId === character.id;
  const disabled = !scope.apiKey || scope.isError || scope.isFetching || pending || !original;
  const verb = instances.length ? t.compendium_manage_powers : t.compendium_new_power;
  const create = () => {
    toast.dismiss('compendium-change');
    if (original) setPanel({ expectedPowers: original, draft: { ...CreateDefaultPower(), name, powerSpecificationId: specId } });
  };
  const close = () => setPanel(undefined);
  const stale = panel && JSON.stringify(panel.expectedPowers) !== JSON.stringify(original);
  const alreadyCreated = panel && instances.some(power => power.id === panel.draft.id);
  if (alreadyCreated) close();

  return <div className="flex flex-wrap items-center justify-center gap-2 p-2 sm:justify-start [overflow-wrap:anywhere]">
    {instances.length > 0 && <Badge variant="outline">{t.compendium_owned} · {instances.length}</Badge>}
    <Dialog open={!!panel && !alreadyCreated} onOpenChange={open => {
      if (pending) return;
      if (open) create();
      else close();
    }}>
      <DialogTrigger asChild ref={trigger}>
        <Button type="button" className="h-auto min-h-10 max-w-full whitespace-normal" disabled={disabled}
          variant="outline" aria-label={`${verb}: ${name} → ${character.name}`}>{verb}</Button>
      </DialogTrigger>
      {panel && <DialogContent onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus}
        aria-busy={pending} className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere] aria-busy:[&>button]:hidden">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>{character.name}</DialogDescription>
        </DialogHeader>
        {stale && <p role="alert">{t.compendium_changed_elsewhere} {t.compendium_stale_draft}</p>}
        {!panel.removing && instances.map(power => {
          const label = powerChoice(power, character.powers.indexOf(power));
          const count = original?.find(item => item.id === power.id)?.spellsIds.length ?? power.spells.length;
          return <div key={power.id} className="grid min-w-0 gap-2 rounded-md border p-3 text-sm">
            <strong>{label}</strong>
            <span>{t.spells} · {count}</span>
            {count > 0 ? <>
              <p>{t.compendium_power_keeps_spells}</p>
              <Link onNavigate={close} aria-disabled={pending} onClick={event => { if (pending) event.preventDefault(); }} className="underline" href={`/characters/${character.id}/edit?tab=combat`}>{t.compendium_edit_powers}</Link>
            </> : <Button type="button" variant="outline" disabled={disabled || stale}
              className="h-auto min-h-10 whitespace-normal" aria-label={`${t.compendium_delete_power}: ${label}`}
              onClick={() => setPanel({ ...panel, removing: power })}>{t.compendium_delete_power}</Button>}
          </div>;
        })}
        <fieldset className="min-w-0" disabled={pending} hidden={!!panel.removing}><PowerForm initial={panel.draft} disabled={disabled || !!stale} onCreate={async value => {
          const { id, name, type, level, bonus, essence, description, powerSpecificationId } = value;
          const power = { name, type, level, bonus, essence, description, powerSpecificationId };
          if (await scope.setPower(id, { action: 'create', power, expectedPowers: panel.expectedPowers }, name)) close();
        }} /></fieldset>
        {panel.removing && <>
          <p role="status">{t.compendium_confirm_power} <strong>{powerChoice(panel.removing, character.powers.findIndex(power => power.id === panel.removing?.id))}</strong></p>
          <DialogFooter className="flex-wrap">
            <Button type="button" variant="outline" disabled={pending} onClick={() => setPanel({ ...panel, removing: undefined })}>{t.cancel}</Button>
            <Button type="button" variant="destructive" className="h-auto min-h-10 whitespace-normal"
              disabled={disabled || stale} aria-busy={pending} onClick={async () => {
                if (!panel.removing) return;
                const saved = await trackRemoval(instances.length === 1,
                  scope.setPower(panel.removing.id, { action: 'remove', expectedPowers: panel.expectedPowers }, panel.removing.name));
                if (saved) close();
              }}>{t.compendium_delete_power}</Button>
          </DialogFooter>
        </>}
      </DialogContent>}
    </Dialog>
    <span className="min-w-0 text-sm text-muted-foreground">{scope.apiKey ? character.name : t.compendium_key_required}</span>
  </div>;
}

function PowerForm({ initial, disabled, onCreate }: { initial: Power; disabled: boolean; onCreate: (value: Power) => Promise<void> }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Power>({
    defaultValues: initial, resolver: typedZodResolver(powerSchema),
  });
  return <form className="grid min-w-0 gap-3 text-sm" onSubmit={handleSubmit(onCreate)} noValidate>
    <strong>{t.compendium_new_power}</strong>
    <label>{t.name}<Input {...register('name')} aria-invalid={!!errors.name} /></label>
    <label>{t.type}
      <select className="h-10 w-full rounded-md border bg-background px-2" {...register('type')}>
        {allowedPowerTypes.map(type => <option key={type} value={type}>{type === 'wiez' ? t.wiez : t.compendium_power_kind}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-2">
      {(['level', 'bonus', 'essence'] as const).map(field => <label className="min-w-20 flex-1" key={field}>
        {t[field]}<Input type="number" inputMode="numeric" {...register(field, { valueAsNumber: true })} aria-invalid={!!errors[field]} />
      </label>)}
    </div>
    <label>{t.description}<Textarea {...register('description')} aria-invalid={!!errors.description} /></label>
    {Object.keys(errors).length > 0 && <div role="alert">
      {t.compendium_invalid_power}
      {Object.values(errors).map((error, index) => <p key={index}>{error.message}</p>)}
    </div>}
    <DialogFooter>
      <DialogClose asChild><Button type="button" variant="outline">{t.cancel}</Button></DialogClose>
      <Button type="submit" disabled={disabled || isSubmitting} aria-busy={isSubmitting}>{t.compendium_create}</Button>
    </DialogFooter>
  </form>;
}
