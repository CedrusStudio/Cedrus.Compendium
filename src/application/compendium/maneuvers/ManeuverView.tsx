"use client";

import { CharacterMembershipAction } from '@/application/compendium/character-scope/CharacterMembershipAction';
import client from "@/infrastructure/clients/maneuversClient";
import { type Maneuver } from "@/domain/characters/combat/Maneuver";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { describeManeuverDetails } from "@/domain/combat-lab/effects/describeManeuver";
import { displayedText } from '@/common/translations';
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { LabEffectSummary } from "../LabEffectSummary";
import PriceBadge from '@/common/components/badges/PriceBadge';
import { CastTimingBadge } from "../CastTimingBadge";
import DeleteButton from '@/common/components/buttons/DeleteButton';
import { useDeleteEntity } from "@/application/common/hooks/useDeleteEntity";
import { ManeuverWithEffectsDto, maneuverWithEffectsSchema } from "@/persistence/schemas/characters/combat/maneuverSchema";
import RequirementsView from "@/application/common/RequirementsView";
import ReplacesView from "@/application/common/ReplacesView";
import ReplacesListField from "@/application/common/replaces/ReplacesListField";
import { createCompendiumFormId } from "@/application/compendium/compendiumFormConstants";
import SummaryView from "@/application/common/SummaryView";
import { EditFormForSheet } from "@/common/components/form/EditFormForSheet";
import { EditSheet } from "@/common/components/sheets/EditSheet";
import PerkEditableFields from "@/application/common/PerkEditableFields";
import CastablePerkEditableFields from "@/application/common/combat/CastablePerkEditableFields";
import { ManeuverEffectsEditableFields } from "@/application/combat-lab/effects-editor/ManeuverEffectsEditableFields";
import CompendiumView from "@/application/compendium/CompendiumView";
import CompendiumEditView from "@/application/compendium/CompendiumEditView";
import PerkableBadgeView from "@/application/compendium/PerkableBadgeView";
import OwnedByCharacters from "@/application/common/OwnedByCharacters";

type ManeuverViewProps =
{
  maneuver: Maneuver;
  disableEdit?: boolean;
  characterScope?: boolean;
  onDelete?: (id: string) => void;
  onDeleteUncertain?: () => void;
}

export default function ManeuverView({ maneuver, disableEdit = false, characterScope = false, onDelete, onDeleteUncertain }: ManeuverViewProps)
{
  const { deleteEntity: deleteManeuver, isPending } = useDeleteEntity({
    client,
    queryKey: ['maneuvers'],
    redirectPath: onDelete ? undefined : '/compendium/maneuvers',
    onDeleted: onDelete,
    onDeleteUncertain,
  });

  return (
    <CompendiumView characterActions={characterScope ? <CharacterMembershipAction kind="maneuvers" entityId={maneuver.id} label={`${maneuver.name} ${maneuver.grade}`} /> : undefined}>

      <SummaryView entity={maneuver} />
      
      <div className="p-2 rounded-md w-full">
        <RequirementsView useCompendiumCharacter={characterScope} entityWithRequirements={maneuver} />
      </div>

      <ReplacesView entity={maneuver} group="maneuvers" />

      <ManeuverEffectsInfo maneuver={maneuver} />

      <OwnedByCharacters entity="maneuvers" id={maneuver.id} />

      <PerkableBadgeView>

        <PriceBadge price={maneuver.price} />
        
        <CastTimingBadge castTime={maneuver.castTime} cooldown={maneuver.cooldown} />

        {
          !disableEdit && (
            <CompendiumEditView>
              <DeleteButton id={maneuver.id} isPending={isPending} deleteAction={deleteManeuver} />

              <EditFormForSheet<ManeuverWithEffectsDto>
                entityId={maneuver.id}
                defaultValues={{ ...maneuver, structuredRequirements: maneuver.structuredRequirements ?? [], replaces: maneuver.replaces ?? [] }}
                schema={maneuverWithEffectsSchema}
                updateFn={client.update}
                formId={createCompendiumFormId.maneuver(maneuver.id)}
                renderSheetContent=
                {
                  (isPending, formId) => (
                    <EditSheet
                      isPending={isPending}
                      formId={formId}
                      title={displayedText.editManeuver}
                    >
                      <PerkEditableFields entityType="maneuvers" />
                      <ReplacesListField group="maneuvers" />
                      <CastablePerkEditableFields />
                      <ManeuverEffectsEditableFields />
                    </EditSheet>
                  )
                }
                cacheKeys={['maneuvers']}
              />

            </CompendiumEditView>
          )
        }
      </PerkableBadgeView>

    </CompendiumView>
  );
}

function ManeuverEffectsInfo({ maneuver }: { maneuver: Maneuver })
{
  const definition = toManeuverDefinition(maneuver);
  const active = duelManeuver(definition);
  const needsProfile = active.simulatable === false && definition.simulatable !== false &&
    duelManeuver(definition, true).simulatable !== false;
  return <LabEffectSummary source={maneuver.description} detail={describeManeuverDetails(active)}
    count={active.effects.length} rule={!!active.warrior} excluded={active.simulatable === false}
    reason={active.unsupportedReason} needsProfile={needsProfile} />;
}
