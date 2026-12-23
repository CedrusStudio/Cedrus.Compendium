import StatisticsCard from "@/application/characters/statistics/StatisticsCard";
import { Character } from "@/domain/characters/Character";
import { displayedText } from "@/common/translations";
import { attributesIcons, characteristicIcons } from "@/common/icons";

export default function StatisticsView(input: { character: Character; greaterFencing?: number })
{
  const { character, greaterFencing = 0 } = input;

  return (
    <div className="flex flex-col gap-4">
        <StatisticsCard 
          title={displayedText.characteristics} 
          statistics={Object.entries(character.characteristics).map(([name, value]) => [name, value, characteristicIcons[name]])} 
        />

        <StatisticsCard 
          title={displayedText.attributes} 
          statistics={Object.entries(character.attributes).map(([name, value]) => [name, value, attributesIcons[name]])} 
        />
      {greaterFencing > 0 && (
        <p className="text-sm text-muted-foreground">
          Większy Fechtunek daje +{greaterFencing} do bazowego Fechtunku. Premia jest już uwzględniona w wartości wpisanej na karcie.
        </p>
      )}
    </div>
  );
};