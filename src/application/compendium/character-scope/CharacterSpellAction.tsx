"use client";

import { useState } from 'react';
import { useOwnedDialogFocus } from './useOwnedDialogFocus';
import { toast } from 'sonner';
import Link from 'next/link';
import { Badge } from '@/ui/badge';
import { Button } from '@/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/ui/dialog';
import { displayedText as t } from '@/common/translations';
import type { CharacterScope } from './CompendiumCharacterScopeProvider';
import { powerChoice } from './powerChoice';

export function CreatePowerLink({ scope, onNavigate }: { scope: CharacterScope; onNavigate?: () => void }) {
  // Clear the owned-only filter so the player can pick a first specification.
  return <Link href="/compendium/powers" className="underline" onNavigate={() => { scope.setOnlyOwned(false); onNavigate?.(); }}>
    {t.compendium_new_power}
  </Link>;
}

export function CharacterSpellAction({ scope, spellId, name }: { scope: CharacterScope; spellId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { trigger, onOpenAutoFocus, onCloseAutoFocus, trackRemoval } = useOwnedDialogFocus(scope.onlyOwned);
  const character = scope.character!;
  const powers = character.membershipSnapshot?.powers ?? [];
  const count = powers.filter(power => power.spellsIds.includes(spellId)).length;
  const pending = scope.pendingCharacterId === character.id;
  const disabled = !scope.apiKey || pending || scope.isError || scope.isFetching;
  const verb = count ? t.compendium_spell_powers : t.compendium_assign_spell;
  const ambiguous = new Set(powers.map(power => power.id)).size !== powers.length;

  return <div className="flex flex-wrap items-center justify-center gap-2 p-2 sm:justify-start [overflow-wrap:anywhere]">
    {count > 0 && <Badge variant="outline">{t.compendium_owned} · {count}</Badge>}
    <Dialog open={open} onOpenChange={next => {
      if (pending) return;
      if (next) toast.dismiss('compendium-change');
      setOpen(next);
    }}>
      <DialogTrigger asChild ref={trigger}>
        <Button type="button" className="h-auto min-h-10 max-w-full whitespace-normal" disabled={disabled}
          variant="outline" aria-label={`${verb}: ${name} → ${character.name}`}>{verb}</Button>
      </DialogTrigger>
      <DialogContent onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus}
        aria-busy={pending} className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere] aria-busy:[&>button]:hidden">
        <DialogHeader>
          <DialogTitle>{name} · {character.name}</DialogTitle>
          <DialogDescription>{powers.length ? t.compendium_choose_power : t.compendium_needs_power}</DialogDescription>
        </DialogHeader>
        {powers.length === 0 && <CreatePowerLink scope={scope} onNavigate={() => setOpen(false)} />}
        {ambiguous && <p role="alert">{t.compendium_stale_draft}</p>}
        {character.powers.map((power, index) => {
          const label = powerChoice(power, index);
          const present = powers[index]?.spellsIds.includes(spellId);
          const action = present ? t.compendium_detach_spell : t.compendium_add_spell;
          return <div key={`${index}:${power.id}`} className="grid min-w-0 gap-2 rounded-md border p-3 text-sm">
            <strong>{label}</strong>
            <Button type="button" variant={present ? 'secondary' : 'outline'} className="h-auto min-h-10 whitespace-normal"
              disabled={disabled || ambiguous || powers[index]?.id !== power.id} aria-label={`${action}: ${label}`}
              onClick={async () => {
                const saved = await trackRemoval(present && count === 1,
                  scope.setSpell(power.id, spellId, !present, `${name} · ${label}`));
                if (saved) setOpen(false);
              }}>{action}</Button>
          </div>;
        })}
      </DialogContent>
    </Dialog>
    <span className="min-w-0 text-sm text-muted-foreground">{scope.apiKey ? character.name : t.compendium_key_required}</span>
  </div>;
}
