/** Additional snapshot-only projections introduced with duel-18. */
export const duel18ProfileRuleNames = {
  heavyBlow: "Ciężki Cios",
  shatter: "Roztrzaskanie",
  barrage: "Grad Ciosów",
  furiousCharge: "Gniewne Natarcie",
  professionalStrike: "Cios Zawodowca",
  splitStrike: "Rozszczepienie",
  piercingShot: "Przeszywający Strzał",
  preciseShot: "Precyzyjny Strzał",
  excellentShot: "Znakomity Strzał",
  aimedShot: "Mierzony Strzał",
  criticalArrow: "Krytyczna Strzała",
  seasonedArcher: "Wytrawny Strzelec",
  scatterShot: "Roztrzał",
  veteranShot: "Strzał Weterana",
  longDraw: "Długi Naciąg",
  pressureBlow: "Napór",
  rawStrength: "Surowa Siła",
  powerParry: "Siłowa Parada",
  hawkStrike: "Uderzenie Jastrzębia",
  awareness: "Świadomość Otoczenia",
} as const;

export const priorityRuleNames = {
  elusiveness: "Nieuchwytność",
  instinctiveAttack: "Instynktowny Atak",
} as const;

export const profileRuleNames = { ...duel18ProfileRuleNames, ...priorityRuleNames };

export type ProfileRule = keyof typeof profileRuleNames;

export function isPriorityRule(rule: string | undefined): rule is keyof typeof priorityRuleNames
{
  return rule !== undefined && Object.hasOwn(priorityRuleNames, rule);
}

export function isProfileRule(rule: string | undefined): rule is ProfileRule
{
  return rule !== undefined && Object.hasOwn(profileRuleNames, rule);
}

export const profileRuleKeys = Object.keys(profileRuleNames) as ProfileRule[];
