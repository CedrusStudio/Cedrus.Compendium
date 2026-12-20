"use client";

import { useState } from 'react';
import { useOwnedDialogFocus } from './useOwnedDialogFocus';
import { Button } from '@/ui/button';
import { Badge } from '@/ui/badge';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/ui/dialog';
import { displayedText as t } from '@/common/translations';
import type { CharacterScope } from './CompendiumCharacterScopeProvider';

export function CharacterRaceAction({ scope, raceId, name }: { scope: CharacterScope; raceId: string; name: string }) {
  const { trigger, onOpenAutoFocus, onCloseAutoFocus, trackRemoval } = useOwnedDialogFocus(scope.onlyOwned);
  const character = scope.character!;
  const currentId = character.membershipSnapshot?.raceId;
  const [openedAt, setOpenedAt] = useState<string | null>();
  // Close a stale confirmation without replacing the trigger that receives focus.
  if (openedAt !== undefined && openedAt !== currentId) setOpenedAt(undefined);
  const removing = currentId === raceId;
  const verb = removing ? t.compendium_clear_race : currentId ? t.compendium_change_race : t.compendium_set_race;
  const current = character.race?.name ?? currentId ?? t.compendium_without_race;
  const proposed = removing ? t.compendium_without_race : name;
  const pending = scope.pendingCharacterId === character.id;
  const disabled = !scope.apiKey || scope.isError || scope.isFetching || pending || currentId === undefined;
  return <div className="flex flex-wrap items-center justify-center gap-2 p-2 sm:justify-start [overflow-wrap:anywhere]">
    {removing && <Badge variant="outline">{t.compendium_owned}</Badge>}
    <Dialog open={openedAt !== undefined && openedAt === currentId} onOpenChange={open => { if (!pending) setOpenedAt(open ? currentId : undefined); }}>
      <DialogTrigger asChild ref={trigger}>
        <Button type="button" variant="outline" className="h-auto min-h-10 max-w-full whitespace-normal"
          disabled={disabled} aria-label={`${verb}: ${name} → ${character.name}`}>{verb}</Button>
      </DialogTrigger>
      <DialogContent onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus}
        aria-busy={pending} className="aria-busy:[&>button]:hidden">
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">{verb} · {character.name}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            <span className="mb-2 block font-medium text-foreground">{current} → {proposed}</span>
            {t.compendium_race_impact}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-wrap">
          <DialogClose asChild><Button type="button" disabled={pending} variant="outline">{t.cancel}</Button></DialogClose>
          <Button type="button" className="h-auto min-h-10 whitespace-normal" disabled={disabled} aria-busy={pending}
            onClick={async () => {
              const saved = await trackRemoval(removing, scope.setRace(removing ? null : raceId, proposed));
              if (saved) setOpenedAt(undefined);
            }}>{verb}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <span className="min-w-0 text-sm text-muted-foreground">{scope.apiKey ? character.name : t.compendium_key_required}</span>
  </div>;
}
