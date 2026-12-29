"use client";

import { Card, CardContent, CardHeader, CardTitle } from '@/ui/card';
import { Button } from '@/ui/button';
import { Badge } from '@/ui/badge';
import { displayedText } from "@/common/translations";
import { Power, Spell, type PowerSpecification } from "@/domain/characters/combat/Power";
import { Field } from '@/common/components/fields';
import { getBadgeVariant, getCastTimeColors } from '@/common/colors';
import { battleIcon, cooldownIcon, costIcon, nextIcon, removePreviousIcon, resetIcon } from '@/common/icons';
import { EndTurn, type CastTime } from '@/domain/characters/Castable';
import { useMemo, useState } from 'react';
import InfoContentWithTags from '@/common/components/tags/InfoContentWithTags';
import { useQuery } from '@tanstack/react-query';
import powerSpecificationsClient from '@/infrastructure/clients/powerSpecificationsClient';
import PowerRollsCard from '@/application/characters/combat/power/PowerRollsCard';
import ChangeButtons from '@/common/components/buttons/ChangeButtons';
import { Label } from '@/ui/label';
import { gainIcon, lossIcon } from '@/common/icons';
import { DispatchSetInput, resolveSetState } from '@/common/global/resolveSetState';
import PowerOffenseSelector from '@/application/characters/combat/power/PowerOffenseSelector';
import TagsView from '@/common/components/tags/TagsView';
import { cn } from '@/lib/utils';
import CastableSearchFilters from '@/application/characters/combat/CastableSearchFilters';
import { filterCastables, getAvailableCastableTags } from '@/application/characters/combat/castableFilters';
import { calculateSpellCost, formatSpellCost } from '@/domain/characters/combat/SpellCost';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible';
import { useCombatRound } from '@/application/characters/combat/CombatRound';
import { ChevronDown } from 'lucide-react';

type PowerCardProps =
{
  power: Power;
}

type UsedPowerOffense =
{
  entryType: "power-offense";
  label: string;
  cost: number;
}

type UsedSpellAction =
{
  entryType: "spell";
  name: string;
  castTime: Spell['castTime'];
  cost: number;
};

type UsedPowerAction = UsedSpellAction | UsedPowerOffense | EndTurn;

function isUsedSpellAction(action: UsedPowerAction): action is UsedSpellAction
{
  return action !== "end" && "entryType" in action && action.entryType === "spell";
}

function isUsedPowerOffense(action: UsedPowerAction): action is UsedPowerOffense
{
  return action !== "end" && "entryType" in action && action.entryType === "power-offense";
}

function renderUsedActionBadge(usedAction: UsedPowerAction, index: number)
{
  if (usedAction === "end")
  {
    return (
      <Badge key={index} variant="destructive" className='m-1' >
        {nextIcon()}
      </Badge>
    );
  }

  if (isUsedPowerOffense(usedAction))
  {
    return (
      <Badge key={index} variant="cost" className='m-1' >
        {usedAction.label}
      </Badge>
    );
  }

  if (isUsedSpellAction(usedAction))
  {
    return (
      <Badge key={index} variant={getBadgeVariant(usedAction.castTime)} className='m-1' >
        {usedAction.name}
      </Badge>
    );
  }

  return null;
}

export default function PowerCard({ power }: PowerCardProps)
{
  const combat = useCombatRound();
  const usedActions = combat.history.flatMap<UsedPowerAction>(entry =>
  {
    if (entry === "end") return ["end"];
    if (entry.powerId !== power.id || entry.essenceCost === undefined) return [];
    if (entry.kind === "spell")
    {
      return [{ entryType: "spell", name: entry.label, castTime: entry.castTime, cost: entry.essenceCost }];
    }
    return [{ entryType: "power-offense", label: entry.label, cost: entry.essenceCost }];
  });
  const essenceSpent = usedActions.reduce((total, entry) => total + (entry === "end" ? 0 : entry.cost), 0);
  const [essenceAdjustments, setEssenceAdjustments] = useState({ resetCount: 0, increase: 0, loss: 0 });
  const essenceIncrease = essenceAdjustments.resetCount === combat.resetCount ? essenceAdjustments.increase : 0;
  const essenceLoss = essenceAdjustments.resetCount === combat.resetCount ? essenceAdjustments.loss : 0;
  const [essenceIncreaseChangeAmount, setEssenceIncreaseChangeAmount] = useState<number>(1);
  const [essenceLossChangeAmount, setEssenceLossChangeAmount] = useState<number>(1);
  const [searchInput, setSearchInput] = useState("");
  const [selectedCastTimes, setSelectedCastTimes] = useState<CastTime[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  
  // Power offense labels are 1-based, but selector state is 0-based.
  const defaultOffenseIndex = Math.max(0, power.level + power.bonus - 1);
  const [selectedOffenseIndex, setSelectedOffenseIndex] = useState<number>(defaultOffenseIndex);
  const availableSpellTags = useMemo(() => getAvailableCastableTags(power.spells), [power.spells]);
  const filteredSpells = useMemo(() => filterCastables(power.spells,
  {
    searchTerm: searchInput,
    selectedCastTimes,
    selectedTags,
  }), [power.spells, searchInput, selectedCastTimes, selectedTags]);

  // Fetch the PowerSpecification
  const { data: powerSpecification } = useQuery
  ({
    queryKey: ['powerSpecification', power.powerSpecificationId],
    queryFn: () => powerSpecificationsClient.get(power.powerSpecificationId),
    enabled: !!power.powerSpecificationId && power.powerSpecificationId.length > 0,
    staleTime: 5_000
  });
  const hasPowerOffenses = !!(powerSpecification && powerSpecification.offenses && powerSpecification.offenses.length > 0);
  const selectedPowerOffenseIndex = powerSpecification && powerSpecification.offenses.length > 0
    ? Math.min(selectedOffenseIndex, powerSpecification.offenses.length - 1)
    : -1;
  const selectedPowerOffense = selectedPowerOffenseIndex >= 0
    ? powerSpecification?.offenses[selectedPowerOffenseIndex]
    : undefined;
  const availableEssence = power.essence - essenceSpent + essenceIncrease - essenceLoss;
  const powerDescription = power.description.trim();
  const spellStrength = selectedPowerOffenseIndex >= 0
    ? selectedPowerOffenseIndex + 1
    : power.level + power.bonus;

  const addSpellUse = (spell: Spell, spellCost: number) =>
  {
    if (availableEssence < spellCost) return;
    combat.useAction({ ...spell, kind: "spell", label: spell.name, powerId: power.id, essenceCost: spellCost });
  };

  const addSelectedPowerOffenseUse = (index: number) =>
  {
    if (!powerSpecification || powerSpecification.offenses.length === 0)
    {
      return;
    }

    const offenseIndex = Math.min(index, powerSpecification.offenses.length - 1);
    const offense = powerSpecification.offenses[offenseIndex];

    if (!offense || availableEssence < offense.cost)
    {
      return;
    }

    combat.useAction({
      kind: "powerAttack",
      label: `${power.name} ${offenseIndex + 1}`,
      powerId: power.id,
      essenceCost: offense.cost,
    });
  };

  function setEssenceIncreaseIfPositive(dispatchInput: DispatchSetInput<number>) 
  {
    const increase = resolveSetState(dispatchInput, essenceIncrease);
    if (increase >= 0) setEssenceAdjustments({ resetCount: combat.resetCount, increase, loss: essenceLoss });
  }

  function setEssenceLossIfPositive(dispatchInput: DispatchSetInput<number>) 
  {
    const loss = resolveSetState(dispatchInput, essenceLoss);
    if (loss >= 0) setEssenceAdjustments({ resetCount: combat.resetCount, increase: essenceIncrease, loss });
  }

  return (
    <Card className='bg-muted'>
      <CardHeader className='gap-4'>
        
        <CardTitle className="flex flex-col lg:flex-row place-content-around place-item-center">

          <div className="mb-4 flex w-fit max-w-full flex-col items-center gap-3 self-center lg:mb-0 lg:items-start lg:self-auto">
            <div className="flex w-fit max-w-full flex-wrap place-items-center place-content-center gap-4">
              <span className="capitalize font-bold text-2xl text-primary">{power.name}</span>
              <Badge variant="outline" className="p-2 capitalize">
                {displayedText[power.type as keyof typeof displayedText] || power.type}
              </Badge>

              <div className="flex flex-col items-center">
                <span className="text-xs text-muted-foreground mb-1">{displayedText.level}</span>
                <span className="font-bold text-lg text-primary">{power.level}</span>
              </div>

              <div className="flex flex-col items-center">
                <span className="text-xs text-muted-foreground mb-1">{displayedText.bonus}</span>
                <span className="font-bold text-lg text-primary">{power.bonus}</span>
              </div>
            </div>

            {
              powerDescription && (
                <p className="w-full max-w-3xl rounded-md border border-border/20 bg-background/40 px-3 py-2 text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap break-words">
                  {powerDescription}
                </p>
              )
            }

            {
              powerSpecification && <PowerSpecificationSummary powerSpecification={powerSpecification} compact className="w-full self-center lg:self-start" />
            }
          </div>

          <div className='flex flex-col sm:flex-row justify-center items-center gap-4'>

            <div className="flex flex-col items-center">
              <span className="text-xs text-muted-foreground mb-1">{displayedText.essence}</span>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-primary">{availableEssence}</span>
                <span className="text-sm text-muted-foreground">/</span>
                <span className="font-bold text-lg text-muted-foreground">{power.essence}</span>
              </div>
            </div>

            <div className='flex flex-col gap-y-2'>
              <div className='flex gap-2 items-center justify-center'>
                <Label className='text-xs text-muted-foreground'>{gainIcon("size-5")}</Label>
                <ChangeButtons value={essenceIncreaseChangeAmount} setValue={setEssenceIncreaseIfPositive} setChangeAmount={setEssenceIncreaseChangeAmount} resetValue={0} />
              </div>
              <div className='flex gap-2 items-center justify-center'>
                <Label className='text-xs text-muted-foreground'>{lossIcon("size-5")}</Label>
                <ChangeButtons value={essenceLossChangeAmount} setValue={setEssenceLossIfPositive} setChangeAmount={setEssenceLossChangeAmount} resetValue={0} />
              </div>
            </div>
            
          </div>

          {
            powerSpecification && (
              <PowerOffenseSelector 
                powerSpecification={powerSpecification!}
                selectedIndex={selectedOffenseIndex}
                onSelectIndex={setSelectedOffenseIndex}
                onUseSelectedOffense={addSelectedPowerOffenseUse}
                isUseDisabled={!selectedPowerOffense || availableEssence < selectedPowerOffense.cost || !combat.canUse({ kind: "powerAttack" })}
                useButtonLabel={selectedPowerOffense ? `Use ${power.name} ${selectedPowerOffenseIndex + 1}` : undefined}
              />
            )
          }

        </CardTitle>
      </CardHeader>

      <CardContent>
        {/* ROADMAP 2.6 — the header above (name, essence, offense selector) is the
            "quick access" part and always stays visible; the spell grid + usage
            history is the bulkier, secondary content, collapsible to cut down on
            scroll/information overload for characters with several Powers. Open
            by default, so nothing is hidden unless the player chooses to. */}
        <Collapsible defaultOpen>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mb-2 h-7 gap-1 px-2 text-xs text-muted-foreground [&[data-state=open]_svg]:rotate-180"
            >
              <ChevronDown className="h-3.5 w-3.5 transition-transform" />
              {displayedText.spells}
            </Button>
          </CollapsibleTrigger>

          <CollapsibleContent className='grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-2'>

            {
              hasPowerOffenses && powerSpecification && (
                <div className="col-span-full">
                  <PowerRollsCard
                    offenses={powerSpecification.offenses}
                    selectedIndex={Math.min(selectedOffenseIndex, powerSpecification.offenses.length - 1)}
                  />
                </div>
              )
            }

            {
              power.spells.length > 0 && (
                <div className="col-span-full">
                  <CastableSearchFilters
                    searchInput={searchInput}
                    onSearchInputChange={setSearchInput}
                    selectedCastTimes={selectedCastTimes}
                    onSelectedCastTimesChange={setSelectedCastTimes}
                    selectedTags={selectedTags}
                    onSelectedTagsChange={setSelectedTags}
                    availableTags={availableSpellTags}
                  />
                </div>
              )
            }

            {
              filteredSpells.map(spell => <SpellView key={spell.id} spell={spell} spellStrength={spellStrength} addSpellUse={addSpellUse} canUse={combat.canUse({ ...spell, kind: "spell" })} availableEssence={availableEssence} />)
            }

            {
              filteredSpells.length === 0 && (
                <p className='col-span-full text-center text-sm text-muted-foreground'>
                  {displayedText.no_spells_found}
                </p>
              )
            }

            {!combat.shared && <MediumUsedActionsView usedActions={usedActions} removeLastUsage={combat.undo} reset={combat.reset} endTurn={combat.next} />}
            {!combat.shared && <SmallUsedActionsView usedActions={usedActions} removeLastUsage={combat.undo} reset={combat.reset} endTurn={combat.next} />}

          </CollapsibleContent>
        </Collapsible>
      </CardContent>

    </Card>
  );
};

  type PowerSpecificationSummaryProps =
  {
    powerSpecification: PowerSpecification;
    compact?: boolean;
    className?: string;
  }

  function PowerSpecificationSummary({ powerSpecification, compact = false, className }: PowerSpecificationSummaryProps)
  {
    return (
      <div className={cn(
        compact
          ? "rounded-md border border-border/20 bg-background/40 px-3 py-2"
          : "col-span-full rounded-lg border border-border/40 bg-background/70 px-4 py-3",
        className
      )}>
        <div className={compact ? "flex flex-col gap-2" : "flex flex-col gap-3"}>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-row place-content-between gap-2 place-items-center">
              <p className={compact ? "text-sm font-semibold leading-snug" : "text-base font-semibold leading-tight"}>{powerSpecification.name}</p>
              <TagsView tags={powerSpecification.tags} variant="secondary" />
            </div>
          </div>

          {
            powerSpecification.description && (
              <p className={compact ? "max-w-3xl text-xs leading-relaxed text-muted-foreground break-words" : "max-w-4xl text-sm leading-relaxed text-muted-foreground break-words"}>
                {powerSpecification.description}
              </p>
            )
          }

        </div>
      </div>
    );
  }

type UsedActionsViewProps =
{
  usedActions: UsedPowerAction[];
  removeLastUsage: () => void;
  reset: () => void;
  endTurn: () => void;
}

function SmallUsedActionsView({ usedActions, removeLastUsage, reset, endTurn }: UsedActionsViewProps)
{
  return (
    <div className="lg:grid-cols-13 col-span-full lg:hidden">

      <div className="text-sm lg:col-span-10 text-muted-foreground italic flex flex-wrap sm:gap-1 lg:gap-2 py-3">
      {
        usedActions.map((usedAction, index) => renderUsedActionBadge(usedAction, index))
      }
      </div>

      <div className="flex gap-4 justify-center items-center">
        <Button variant="default" className='flex-1 lg:flex-0' onClick={reset} aria-label="Reset power usage" title="Reset power usage">
          {resetIcon()}
        </Button>

        <Button variant="default" className='flex-1 lg:flex-0' onClick={removeLastUsage} aria-label="Undo last power usage" title="Undo last power usage">
          {removePreviousIcon()}
        </Button>

        <Button variant="default" className='flex-1 lg:flex-0' onClick={endTurn} aria-label="End power turn" title="End power turn">
          {nextIcon()}
        </Button>
      </div>
    </div>
  );
}

function MediumUsedActionsView({ usedActions, removeLastUsage, reset, endTurn }: UsedActionsViewProps)
{
  return (
    <div className="hidden lg:grid grid-cols-13 items-center justify-center gap-3 mt-3 pt-4 border-t border-border/40 col-span-full">

      <Button variant="default" className='col-span-1' onClick={reset} aria-label="Reset power usage" title="Reset power usage">
        {resetIcon()}
      </Button>

      <p className="text-sm col-span-10">
        <span className='text-muted-foreground italic'>
        {
          usedActions.map((usedAction, index) => renderUsedActionBadge(usedAction, index))
        }
        </span>
      </p>

      <Button variant="default" className='col-span-1' onClick={removeLastUsage} aria-label="Undo last power usage" title="Undo last power usage">
        {removePreviousIcon()}
      </Button>

      <Button variant="default" className='col-span-1' onClick={endTurn} aria-label="End power turn" title="End power turn">
        {nextIcon()}
      </Button>
    </div>
  );
}

type SpellViewProps =
{
  spell: Spell;
  spellStrength: number;
  addSpellUse: (spell: Spell, spellCost: number) => void;
  canUse: boolean;
  availableEssence: number;
}

function SpellView({ spell, spellStrength, addSpellUse, canUse, availableEssence }: SpellViewProps)
{
  const calculatedSpellCost = calculateSpellCost(spell.cost, spellStrength);
  const formattedSpellCost = formatSpellCost(spell.cost);
  const isSpellDisabled = !canUse || availableEssence < calculatedSpellCost;

  return (
    <div className='flex min-w-0 rounded-md border'>

      <div className='flex min-w-0 flex-1 items-center justify-center p-1.5'>
        <Field value={spell.grade} className="mx-0 min-w-0 flex-wrap gap-1">
          <Field.Label className='min-w-0 text-center wrap-anywhere'>{spell.name}</Field.Label>
          <Field.Value />
          <Field.Info className={`${getCastTimeColors(spell.castTime).text}`}>
            <InfoContentWithTags castable={spell} />
          </Field.Info>
        </Field>
      </div>

      <div className='flex shrink-0 items-center justify-center'>
        <Button type="button" variant="ghost" className="h-full gap-0 rounded-l-none p-0" onClick={() => addSpellUse(spell, calculatedSpellCost)} disabled={isSpellDisabled} aria-label={`Use ${spell.name}`} title={`Use ${spell.name}`}>
          <Badge className='flex p-2 w-15 h-full items-center justify-center rounded-none' variant="cost" title={formattedSpellCost}>
            <span className="scale-100">{costIcon}</span>
            <span>{calculatedSpellCost}</span>
          </Badge>
          <Badge className='flex p-2 w-15 h-full items-center justify-center rounded-l-none' variant={getBadgeVariant(spell.castTime)}>
            {cooldownIcon()}
            <span>{spell.cooldown || battleIcon("scale-80")}</span>
          </Badge>
        </Button>
      </div>

    </div>
  );
}
