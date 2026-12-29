import { Character } from "@/domain/characters/Character";
import PerksList from "@/application/characters/details/PerksList";
import TagsView from "@/common/components/tags/TagsView";
import ExpandableText from "@/common/components/text/ExpandableText";
import Link from "next/link";
import { displayedText } from "@/common/translations";
import CharacterTitleTransition from "@/application/characters/CharacterTitleTransition";

export default function DetailsView({ character }: { character: Character })
{
  const fullName = character.name.trim();
  const title = character.shortName.trim() || fullName;

  return (
    <section className="min-w-0 space-y-5 py-3">
      <header className="space-y-2 text-center wrap-anywhere">
        <CharacterTitleTransition id={character.id} detail>
          <h1 className="text-2xl font-bold text-balance text-primary">{title}</h1>
        </CharacterTitleTransition>

        {fullName && fullName !== title && (
          <p className="text-sm text-balance text-muted-foreground">{fullName}</p>
        )}

        {character.race && (
          <Link
            className="inline-flex min-h-9 max-w-full items-center text-sm font-medium text-primary underline underline-offset-4 pointer-coarse:min-h-11"
            href={`/compendium/races?search=${encodeURIComponent(character.race.name)}`}
          >
            {character.race.name}
          </Link>
        )}

        <TagsView tags={character.tags} variant="outline" className="[&>*]:max-w-full [&>*]:whitespace-normal" />
      </header>

      {character.description?.trim() && (
        <section className="space-y-2 border-t pt-4">
          <h2 className="font-semibold capitalize">{displayedText.description}</h2>
          <ExpandableText
            text={character.description}
            className="max-w-[65ch] text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere"
            align="start"
          />
        </section>
      )}

      <PerksList perks={character.perks} />
    </section>
  );
}
