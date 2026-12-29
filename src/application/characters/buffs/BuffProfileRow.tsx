import { BuffProfile, DamageOffenseBuff, StatisticBuff, WeaponOffenseBuff } from '@/domain/characters/buffs/BuffProfile';
import { displayedText } from '@/common/translations';
import { Button } from '@/ui/button';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/common/components/ui/collapsible';
import { ChevronDown, Sparkles, Zap, Heart, Shield, Swords } from 'lucide-react';

type BuffProfileRowProps =
{
  profile: BuffProfile;
  categoryLabel?: string;
  linkedModeName?: string;
  modeNotice?: string;
  isSavedActive: boolean;
  isPending: boolean;
  onToggle: () => void;
};

export default function BuffProfileRow
(
  { profile, categoryLabel, linkedModeName, modeNotice, isSavedActive, isPending, onToggle }: BuffProfileRowProps
)
{
  const sections = collectBuffProfileModifierSections(profile);
  const modifiers = sections.flatMap(section => section.modifiers);
  const preview = modifiers.slice(0, 2).join(' · ');
  const remaining = modifiers.length - 2;
  const status = isSavedActive
    ? modeNotice ? `Zapisany · ${modeNotice}` : 'Działa w walce'
    : modeNotice ?? (linkedModeName ? 'Zgodny z wyborem w walce' : undefined);
  const context = [categoryLabel, linkedModeName, status].filter(Boolean).join(' · ');
  const action = isSavedActive ? 'Wycofaj' : 'Zastosuj';

  return (
    <li className='py-2'>
      <Collapsible className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3'>
        <div className='min-w-0'>
          <CollapsibleTrigger
            className='group flex min-h-9 max-w-full items-center gap-1.5 rounded text-left text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11'
          >
            <ChevronDown aria-hidden='true' className='size-4 shrink-0 group-data-[state=open]:rotate-180' />
            <span className='min-w-0 wrap-anywhere'>{profile.name}</span>
          </CollapsibleTrigger>
          <div className='space-y-0.5 pl-5 text-xs leading-relaxed wrap-anywhere'>
            {context && <p className='text-muted-foreground'>{context}</p>}
            {preview && <p>{preview}{remaining > 0 && ` · ${remaining} więcej`}</p>}
          </div>
        </div>

        <Button
          type='button'
          size='sm'
          variant={isSavedActive ? 'outline' : 'default'}
          className='min-h-9 pointer-coarse:min-h-11'
          aria-label={`${action} ${profile.name}`}
          disabled={isPending}
          onClick={onToggle}
        >
          {action}
        </Button>

        <CollapsibleContent className='col-span-full min-w-0 space-y-3 pb-1 pl-5 pt-3 text-sm wrap-anywhere'>
          {profile.description?.trim() && (
            <p className='max-w-[65ch] text-muted-foreground whitespace-pre-wrap'>{profile.description}</p>
          )}

          {sections.length > 0 ? sections.map(section => (
            <div key={section.title} className='space-y-1'>
              <p className='flex items-center gap-1.5 font-medium capitalize'>
                {section.icon}
                {section.title}
              </p>
              <ul className='space-y-0.5 pl-5'>
                {section.modifiers.map(modifier => <li key={modifier}>{modifier}</li>)}
              </ul>
            </div>
          )) : (
            <p className='text-muted-foreground'>Brak modyfikatorów.</p>
          )}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

const iconClassName = 'h-3.5 w-3.5';
const SECTION_ICONS: Record<'characteristics' | 'attributes' | 'health' | 'defense' | 'offense', React.ReactNode> =
{
  characteristics: <Sparkles aria-hidden='true' className={iconClassName} />,
  attributes: <Zap aria-hidden='true' className={iconClassName} />,
  health: <Heart aria-hidden='true' className={iconClassName} />,
  defense: <Shield aria-hidden='true' className={iconClassName} />,
  offense: <Swords aria-hidden='true' className={iconClassName} />,
};

function collectBuffProfileModifierSections(profile: BuffProfile): { title: string; icon: React.ReactNode; modifiers: string[] }[]
{
  return [
    { title: displayedText.characteristics, icon: SECTION_ICONS.characteristics, modifiers: collectStatisticSectionModifiers(profile.characteristics) },
    { title: displayedText.attributes, icon: SECTION_ICONS.attributes, modifiers: collectStatisticSectionModifiers(profile.attributes) },
    { title: displayedText.health, icon: SECTION_ICONS.health, modifiers: collectSimpleModifiers(profile.health) },
    { title: displayedText.defense, icon: SECTION_ICONS.defense, modifiers: collectSimpleModifiers(profile.defense) },
    { title: displayedText.offense, icon: SECTION_ICONS.offense, modifiers: collectOffenseModifiers(profile) },
  ].filter(section => section.modifiers.length > 0);
}

function collectStatisticSectionModifiers(section: Record<string, StatisticBuff>): string[]
{
  return Object.entries(section).flatMap(([sectionName, statistic]) =>
    Object.entries(statistic)
      .filter(([, value]) => value !== 0)
      .map(([fieldName, value]) => `${modifierLabel(sectionName)}: ${modifierLabel(fieldName)} ${formatModifier(value)}`)
  );
}

function collectSimpleModifiers(section: Record<string, number>): string[]
{
  return Object.entries(section)
    .filter(([, value]) => value !== 0)
    .map(([fieldName, value]) => `${modifierLabel(fieldName)} ${formatModifier(value)}`);
}

function collectOffenseModifiers(profile: BuffProfile): string[]
{
  return [
    ...collectDamageOffenseSectionModifiers(displayedText.leading, profile.offense.leadingWeapon),
    ...collectDamageOffenseSectionModifiers(displayedText.secondary, profile.offense.secondaryWeapon),
    ...collectDamageOffenseSectionModifiers(displayedText.damageBonus, profile.offense.damageBonus),
    ...collectDamageOffenseSectionModifiers(displayedText.bonusDamage, profile.offense.additionalDamageBonus),
  ];
}

function collectDamageOffenseSectionModifiers(label: string, section: DamageOffenseBuff | WeaponOffenseBuff): string[]
{
  return Object.entries(section)
    .filter(([, value]) => value !== 0)
    .map(([fieldName, value]) => `${label}: ${translateOffenseField(fieldName)} ${formatModifier(value)}`);
}

function translateOffenseField(fieldName: string): string
{
  if (fieldName === 'criticalPower')
  {
    return `${displayedText.critical} ${displayedText.power}`;
  }

  if (fieldName === 'criticalRange')
  {
    return `${displayedText.critical} ${displayedText.range}`;
  }

  return modifierLabel(fieldName);
}

function modifierLabel(fieldName: string): string
{
  return displayedText[fieldName as keyof typeof displayedText] ?? fieldName;
}

function formatModifier(value: number): string
{
  return `${value >= 0 ? '+' : ''}${value}`;
}
