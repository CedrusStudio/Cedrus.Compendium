"use client";

import { CharacterSpellAction } from './CharacterSpellAction';
import { CharacterPowerAction } from './CharacterPowerAction';
import { CharacterRaceAction } from './CharacterRaceAction';
import { Check, Plus, Minus } from 'lucide-react';
import { Button } from '@/ui/button';
import { Badge } from '@/ui/badge';
import { displayedText as t } from '@/common/translations';
import { compendiumMembershipKinds, equipmentKinds, type CompendiumMembershipKind, type EquipmentKind } from '@/domain/characters/characterMembership';
import { ownedFilterFor, type CharacterOwnedKind } from '../characterOwnership';
import { useOptionalCompendiumCharacterScope } from './CompendiumCharacterScopeProvider';

export function CharacterMembershipAction({ kind, entityId, label }: { kind: CharacterOwnedKind; entityId: string; label: string }) {
  const scope = useOptionalCompendiumCharacterScope();
  if (!scope?.character) return null;
  if (kind === 'powerSpecifications') return <CharacterPowerAction key={scope.character.id} scope={scope} specId={entityId} name={label} />;
  if (kind === 'spells') return <CharacterSpellAction key={scope.character.id} scope={scope} spellId={entityId} name={label} />;
  if (kind === 'races') return <CharacterRaceAction key={scope.character.id}
    scope={scope} raceId={entityId} name={label} />;
  const present = ownedFilterFor(scope.character, kind).values.includes(entityId);
  const mutable = compendiumMembershipKinds.includes(kind as CompendiumMembershipKind);
  const equipment = equipmentKinds.includes(kind as EquipmentKind);
  const verb = equipment
    ? present ? t.compendium_detach_gear : t.compendium_attach_gear
    : present ? t.compendium_remove_from_character : t.compendium_add_to_character;
  const disabled = !scope.apiKey || scope.isError || scope.isFetching || scope.pendingCharacterId === scope.character.id;
  return <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 p-2 sm:justify-start">
    {present && <Badge variant="outline"><Check className="mr-1 size-3" />{t.compendium_owned}</Badge>}
    {mutable && <Button type="button" className="h-auto min-h-10 max-w-full whitespace-normal" variant={present ? 'ghost' : 'outline'} size="sm" disabled={disabled}
      title={!scope.apiKey ? t.compendium_key_required : undefined}
      aria-label={`${verb}: ${label} → ${scope.character.name}`}
      onClick={() => {
        // Move focus before the confirmed refresh can unmount the filtered row.
        if (scope.onlyOwned && present) document.querySelector<HTMLElement>('[data-character-owned-filter]')?.focus();
        void scope.setMembership(kind as CompendiumMembershipKind, entityId, !present, label);
      }}>
      {present ? <Minus className="size-4" /> : <Plus className="size-4" />}
      {verb}
    </Button>}
    {equipment && <span className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">{scope.character.name}</span>}
    {mutable && !scope.apiKey && <span className="text-xs text-muted-foreground">{t.compendium_key_required}</span>}
  </div>;
}
