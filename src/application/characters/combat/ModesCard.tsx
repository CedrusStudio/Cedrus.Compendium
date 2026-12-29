"use client";

import { DataCard } from "@/common/components/cards/DataCard";
import { Separator } from "@/common/components/ui/separator";
import type { Mode } from "@/domain/characters/combat/Mode";
import { useId, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { displayedText } from "@/common/translations";
import TagsView from "@/common/components/tags/TagsView";
import ExpandableText from "@/common/components/text/ExpandableText";
import { ProfileAction, ProfileEffectLabel } from "@/application/characters/buffs/ProfileControls";

type ModesCardProps =
{
  name: string;
  modes: Mode[];
  excluded?: string[];
  selectedModeId?: string;
  onSelectedModeIdChange?: (modeId: string | undefined) => void;
  linkedProfiles?: LinkedModeProfile[];
  disabled?: boolean;
  /** Ids of modes that have an associated modifier profile. */
  linkedModeIds?: string[];
  effectsSuspended?: boolean;
  profilesPending?: boolean;
};

type LinkedModeProfile =
{
  id: string;
  name: string;
  isActive: boolean;
  onApply: () => void;
  onWithdraw: () => void;
};

const NONE_SELECTED_MODE = '__none__';

export default function ModesCard
(
  {
    name, modes, excluded, selectedModeId, onSelectedModeIdChange, linkedProfiles = [],
    disabled = false, linkedModeIds = [], effectsSuspended = false, profilesPending = false,
  }: ModesCardProps
)
{
  const profilesTitleId = useId();
  const [internalSelectedModeId, setInternalSelectedModeId] = useState<string>();
  const resolvedSelectedModeId = selectedModeId ?? internalSelectedModeId;
  const selectedMode = modes.find(mode => mode.id === resolvedSelectedModeId);

  function handleSelectedModeChange(value: string)
  {
    if (disabled || excluded?.includes(value)) return;

    const nextSelectedModeId = value === NONE_SELECTED_MODE ? undefined : value;
    if (onSelectedModeIdChange)
    {
      onSelectedModeIdChange(nextSelectedModeId);
      return;
    }
    setInternalSelectedModeId(nextSelectedModeId);
  }

  return (
    <section aria-label={name} className="min-w-0">
      <DataCard
        title={name}
        variant="muted"
        className="h-full gap-4 py-5"
        contentClassName="flex min-w-0 flex-col items-center gap-3 px-3 sm:px-6"
      >
        <Select value={selectedMode?.id ?? NONE_SELECTED_MODE} onValueChange={handleSelectedModeChange} disabled={disabled}>
          <SelectTrigger className="min-h-9 w-fit max-w-full whitespace-normal text-center capitalize data-[size=default]:h-auto pointer-coarse:min-h-11" aria-label={name}>
            <SelectValue>
              <span className="min-w-0 wrap-anywhere">
                {selectedMode ? `${selectedMode.name} ${selectedMode.grade}` : displayedText.none}
              </span>
            </SelectValue>
          </SelectTrigger>

          <SelectContent>
            <SelectItem value={NONE_SELECTED_MODE} className="pointer-coarse:min-h-11">{displayedText.none}</SelectItem>
            {modes.map(mode => {
              const modeName = `${mode.name} ${mode.grade}`;
              const hasProfile = linkedModeIds.includes(mode.id);

              return (
                <SelectItem
                  key={mode.id}
                  value={mode.id}
                  textValue={modeName}
                  disabled={excluded?.includes(mode.id)}
                  aria-description={hasProfile ? 'Ma profil wzmocnień' : undefined}
                  className="whitespace-normal wrap-anywhere pointer-coarse:min-h-11"
                >
                  <span className="min-w-0">{modeName}</span>
                  {hasProfile && <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">· profil</span>}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        {selectedMode && (selectedMode.description?.trim() || selectedMode.tags.length > 0) && (
          <div className="flex w-full flex-col items-center gap-2">
            <Separator />
            <ExpandableText
              text={selectedMode.description}
              className="text-center text-sm text-muted-foreground italic whitespace-pre-wrap wrap-anywhere"
              clampClassName="line-clamp-4"
              threshold={220}
            />
            <TagsView tags={selectedMode.tags} variant="outline" />
          </div>
        )}

        {selectedMode && linkedProfiles.length > 0 && (
          <div className="w-full border-t pt-2">
            <h3 id={profilesTitleId} className="sr-only">Profile wzmocnień</h3>
            {effectsSuspended && <p className="text-xs text-muted-foreground">Postawa zawieszona.</p>}
            {profilesPending && <p role="status" className="text-xs text-muted-foreground">Zapisywanie profili…</p>}

            <ul aria-labelledby={profilesTitleId} aria-busy={profilesPending} className="divide-y">
              {linkedProfiles.map(profile => (
                <li key={profile.id} className="flex items-center justify-between gap-2 py-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold wrap-anywhere">{profile.name}</span>
                    <ProfileEffectLabel state={profile.isActive ? effectsSuspended ? 'waiting' : 'effective' : 'inactive'} />
                  </div>
                  <ProfileAction
                    name={profile.name}
                    active={profile.isActive}
                    disabled={disabled || profilesPending}
                    onClick={profile.isActive ? profile.onWithdraw : profile.onApply}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </DataCard>
    </section>
  );
}
