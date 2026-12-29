import type { BuffProfile, DamageOffenseBuff, StatisticBuff, WeaponOffenseBuff } from '@/domain/characters/buffs/BuffProfile';
import { displayedText } from '@/common/translations';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/common/components/ui/collapsible';
import { ChevronRight, Sparkles, Zap, Heart, Shield, Swords } from 'lucide-react';
import { ProfileAction, ProfileEffectLabel } from './ProfileControls';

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
  const hasDetails = modifiers.length > 0 || Boolean(profile.description?.trim());
  const modeName = linkedModeName !== profile.name ? linkedModeName : undefined;
  const modeContext = modeNotice ?? (!isSavedActive && linkedModeName ? 'Wybrano w walce' : undefined);
  const context = [modeName ?? (modeContext ? undefined : categoryLabel), modeContext].filter(Boolean).join(' · ');

  return (
    <li className='@container py-3'>
      <Collapsible className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 @min-[44rem]:items-center'>
        <div className='grid min-w-0 items-center gap-x-5 gap-y-1 @min-[44rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'>
          <div className='flex min-h-9 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-5 pointer-coarse:min-h-11'>
            {hasDetails ? (
              <CollapsibleTrigger
                className='group -ml-5 flex min-h-9 min-w-0 max-w-full items-center gap-1 rounded text-left text-base font-bold text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11'
              >
                <ChevronRight aria-hidden='true' className='size-4 shrink-0 text-muted-foreground group-data-[state=open]:rotate-90' />
                <span className='min-w-0 wrap-anywhere'>{profile.name}</span>
              </CollapsibleTrigger>
            ) : (
              <p className='min-w-0 text-base font-bold text-foreground wrap-anywhere'>{profile.name}</p>
            )}
            {isSavedActive && <ProfileEffectLabel state={modeNotice ? 'waiting' : 'effective'} />}
          </div>
          <div className='min-w-0 space-y-0.5 pl-5 text-sm wrap-anywhere @min-[44rem]:pl-0'>
            <p>{preview || 'Brak modyfikatorów'}{remaining > 0 && <span className='text-muted-foreground'> · {remaining} więcej</span>}</p>
            {context && <p className='text-xs text-muted-foreground'>{context}</p>}
          </div>
        </div>

        <ProfileAction name={profile.name} active={isSavedActive} disabled={isPending} onClick={onToggle} />

        {hasDetails && (
          <CollapsibleContent className='col-span-full min-w-0 space-y-3 pb-1 pl-5 pt-3 text-sm wrap-anywhere'>
            {profile.description?.trim() && (
              <p className='max-w-[65ch] text-muted-foreground whitespace-pre-wrap'>{profile.description}</p>
            )}

            {sections.map(section => (
              <div key={section.title} className='space-y-1'>
                <p className='flex items-center gap-1.5 font-medium capitalize'>
                  {section.icon}
                  {section.title}
                </p>
                <ul className='space-y-0.5 pl-5'>
                  {section.modifiers.map(modifier => <li key={modifier}>{modifier}</li>)}
                </ul>
              </div>
            ))}
          </CollapsibleContent>
        )}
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
    { title: displayedText.health, icon: SECTION_ICONS.health, modifiers: collectSimpleModifiers(profile.health, 'Premia do zdrowia') },
    { title: displayedText.defense, icon: SECTION_ICONS.defense, modifiers: collectSimpleModifiers(profile.defense, 'Redukcja') },
    { title: displayedText.offense, icon: SECTION_ICONS.offense, modifiers: collectOffenseModifiers(profile) },
  ].filter(section => section.modifiers.length > 0);
}

function collectStatisticSectionModifiers(section: Record<string, StatisticBuff>): string[]
{
  return Object.entries(section).flatMap(([sectionName, statistic]) =>
    Object.entries(statistic)
      .filter(([, value]) => value !== 0)
      .map(([fieldName, value]) => {
        const name = modifierLabel(sectionName);
        const label = fieldName === 'value' ? name : `${name} · ${modifierLabel(fieldName)}`;
        return `${label} ${formatModifier(value)}`;
      })
  );
}

function collectSimpleModifiers(section: Record<string, number>, bonusLabel: string): string[]
{
  return Object.entries(section)
    .filter(([, value]) => value !== 0)
    .map(([fieldName, value]) => {
      const label = fieldName === 'bonus' ? bonusLabel : modifierLabel(fieldName);
      return `${label} ${formatModifier(value)}`;
    });
}

function collectOffenseModifiers(profile: BuffProfile): string[]
{
  return [
    ...collectDamageOffenseSectionModifiers(displayedText.leading, profile.offense.leadingWeapon),
    ...collectDamageOffenseSectionModifiers(displayedText.secondary, profile.offense.secondaryWeapon),
    ...collectDamageOffenseSectionModifiers('Pula obrażeń', profile.offense.damageBonus, 'Obrażenia'),
    ...collectDamageOffenseSectionModifiers('Pula dodatkowych obrażeń', profile.offense.additionalDamageBonus, 'Dodatkowe obrażenia'),
  ];
}

function collectDamageOffenseSectionModifiers
(
  label: string,
  section: DamageOffenseBuff | WeaponOffenseBuff,
  bonusLabel?: string,
): string[]
{
  return Object.entries(section)
    .filter(([, value]) => value !== 0)
    .map(([fieldName, value]) => {
      const fieldLabel = fieldName === 'bonus' && bonusLabel ? bonusLabel : `${label} · ${translateOffenseField(fieldName)}`;
      return `${fieldLabel} ${formatModifier(value)}`;
    });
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
  return `${value >= 0 ? '+' : '−'}${Math.abs(value)}`;
}
