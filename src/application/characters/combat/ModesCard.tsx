"use client";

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
  const titleId = useId();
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
    <section aria-labelledby={titleId} className="w-full min-w-0 self-start space-y-2 rounded-lg border px-3 py-2 sm:px-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <h2 id={titleId} className="text-sm font-semibold">{name}</h2>

        <Select value={selectedMode?.id ?? NONE_SELECTED_MODE} onValueChange={handleSelectedModeChange} disabled={disabled}>
          <SelectTrigger className="w-full min-h-9 text-left whitespace-normal capitalize data-[size=default]:h-auto pointer-coarse:min-h-11" aria-labelledby={titleId}>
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
      </div>

      {selectedMode && (selectedMode.description?.trim() || selectedMode.tags.length > 0) && (
        <div className="space-y-2">
          {selectedMode.description?.trim() && (
            <ExpandableText
              text={selectedMode.description}
              className="text-sm text-muted-foreground whitespace-pre-wrap wrap-anywhere"
              clampClassName="line-clamp-4"
              threshold={220}
              align="start"
            />
          )}
          <TagsView tags={selectedMode.tags} variant="outline" align="start" />
        </div>
      )}

      {selectedMode && linkedProfiles.length > 0 && (
        <div className="border-t pt-2">
          <h3 id={profilesTitleId} className="text-xs font-medium text-muted-foreground">Profile wzmocnień</h3>
          {effectsSuspended && <p className="text-xs text-muted-foreground">Postawa zawieszona.</p>}
          {profilesPending && <p role="status" className="text-xs text-muted-foreground">Zapisywanie profili…</p>}

          <ul aria-labelledby={profilesTitleId} aria-busy={profilesPending} className="divide-y">
            {linkedProfiles.map(profile => (
              <li key={profile.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-1">
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-sm font-medium">{profile.name}</p>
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
    </section>
  );
}
