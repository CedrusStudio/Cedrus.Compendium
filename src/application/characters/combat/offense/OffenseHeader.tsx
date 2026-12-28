import RollButton from "@/common/components/buttons/RollButton";
import SelectOneOf from "@/common/components/selects/SelectOneOf";
import { Offense } from "@/domain/characters/combat/Offense";
import { cn } from "@/lib/utils";
import { type Dispatch, type ReactNode, type SetStateAction } from "react";
import { type RollPreset, offensePreset } from '@/domain/diceRoller';
import { useOptionalDiceRoller } from '@/application/dice-roller/DiceRollerProvider';
import { Button } from '@/ui/button';
import { diceText, dicePoolNames } from '@/application/dice-roller/DiceRollerPanel';

type OffenseHeaderProps =
{
  offenses: Offense[];
  selectedOffenseIndex: number;
  setSelectedOffenseIndex: Dispatch<SetStateAction<number>>;
  totalResult: () => number;
  handleRoll: () => void;
  className?: string;
  disableInfo?: boolean;
  preset?: RollPreset;
  rollAction?: ReactNode;
};

export default function OffenseHeader({ offenses, selectedOffenseIndex, setSelectedOffenseIndex, totalResult, handleRoll, className, disableInfo, preset, rollAction }: OffenseHeaderProps)
{
  const diceRoller = useOptionalDiceRoller();
  return (
    <div className={cn('flex flex-row place-content-center place-items-center gap-3', className)}>

      <div className='flex max-w-full flex-wrap items-center justify-center gap-1'>
        <RollButton onClick={handleRoll} rollResult={totalResult()} />
        <Button type="button" variant="ghost" className='size-11 p-0 text-lg' aria-label={`${diceText.open}: ${offenses[selectedOffenseIndex]?.name ?? ''}`} title={diceText.open} onClick={() => diceRoller?.open(preset ?? offensePreset(offenses[selectedOffenseIndex], dicePoolNames))}>⋯</Button>
        {rollAction}
      </div>

      {
        offenses.length > 1 && (
          <div className='flex min-w-0 max-w-full flex-row place-content-center place-items-center gap-4'>
            <SelectOneOf name='defense' defaultValue='0' index={selectedOffenseIndex} items={offenses} setIndex={setSelectedOffenseIndex} disableInfo={disableInfo} />
          </div>
        )
      }

    </div>
  );
};
