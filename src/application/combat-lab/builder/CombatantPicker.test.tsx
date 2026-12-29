import { m10Description } from "@/domain/combat-lab/effects/m10Description";
import { defaultPerk } from "@/domain/characters/Perk";
import { defaultManeuver } from "@/domain/characters/combat/Maneuver";
import { defaultPower, defaultPowerOffense, defaultPowerSpecification, defaultSpell } from "@/domain/characters/combat/Power";
import { captureRoster } from "../analysis/designer/roster";
import { SnapshotPerks, formatSnapshotAttack } from "./SnapshotAttack";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CombatantPicker } from "@/application/combat-lab/builder/CombatantPicker";
import { usePowerSpecifications } from "@/application/combat-lab/hooks/usePowerSpecifications";
import { buildSnapshotFromSelection, createSelection, type CombatantSelection } from "@/application/combat-lab/builder/combatantSelection";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { membershipSnapshot } from "@/domain/characters/characterMembership";
import type { ModeFamily } from "@/domain/combat-lab/effects/ModeDefinition";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { w10WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { duelRanks } from "@/domain/combat-lab/engine/duelRules";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";

vi.mock("@/application/characters/hooks/useSearchCharactersSummary", () => ({
  useSearchCharactersSummary: () => ({ characters }),
}));
vi.mock("@/application/combat-lab/hooks/useCharacterById", () => ({
  useCharacterById: (id?: string) => ({ character: characters.find(candidate => candidate.id === id) }),
}));
vi.mock("@/application/combat-lab/hooks/usePowerSpecifications", () => ({
  usePowerSpecifications: vi.fn((card?: { id: string }) => ({
    specifications: card?.id === caster.id ? { [casterSpec.id]: casterSpec } : {},
    isLoading: false,
  })),
}));
vi.mock("@/application/combat-lab/hooks/useModeFamilies", () => ({
  useModeFamilies: (kind: string) => ({ families: kind === "state" ? stateFamilies : [warlord, ...perfectionStances] }),
}));

const character = {
  ...CreateEmptyCharacter({ name: "Próbna postać", shortName: "Próbna", description: "", tags: [] }),
  equipment: { weapons: [], armors: [], shields: [], inventory: [], mounts: [] },
  states: [],
  perks: [{ ...defaultPerk, id: "p", name: "Skupienie na Broni", grade: 2 }],
  offenses: [makeOffense("sword", 2, 4, 1)],
};
const clawFighter = {
  ...character,
  id: "claw-fighter",
  name: "Wojownik ze szponami",
  maneuvers: [{
    ...defaultManeuver, name: "Chwytne Szpony", id: "grasping-claws", cooldown: 3,
    description: "Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.",
    effects: [{ type: "damage" as const, damage: { amount: 0, grade: 0, bonus: 1 }, damageType: "zwyczajne" as const }],
  }],
  offenses: [character.offenses[0]!, makeOffense("other", 2, 4, 1)],
};
const otherClawFighter = { ...clawFighter, id: "other-claw-fighter", name: "Drugi wojownik" };
const shieldFighter = {
  ...character,
  id: "shield-fighter",
  name: "Wojownik z tarczą",
  maneuvers: [{
    ...defaultManeuver, name: "Nagła Zasłona", id: "cover", grade: 1, cooldown: 0, castTime: "Natychmiastowa" as const,
    description: "Dodaje 1 redukcji tarczy oraz +1 do testu refleksu przeciw atakowi strzeleckiemu.",
    structuredRequirements: [{ kind: "ranked" as const, group: "equipment" as const, targetKey: "shield", value: 2 }],
  }],
};
function w10Maneuver(rule: typeof w10WarriorManeuverReviews[number]["rule"])
{
  const { name, grade, castTime, cooldown, original, structuredRequirements } =
    w10WarriorManeuverReviews.find(rank => rank.rule === rule)!;
  return { ...defaultManeuver, id: rule, name, grade, castTime, cooldown, description: original, structuredRequirements: [...structuredRequirements] };
}

const knight = {
  ...character,
  id: "knight",
  name: "Rycerz",
  offenses: [
    { ...makeOffense("two-weapons", 1, 4), secondaryWeapon: makeOffense("dagger", 1, 2).leadingWeapon },
    { ...makeOffense("fists", 1, 1), name: "Pięści bez broni" },
  ],
  defenses: [makeDefense("main"), makeDefense("alternate")],
  defaultDefenseId: "main",
  perks: [{
    ...defaultPerk, id: "defensive-martial", name: "Defensywna walka wręcz", grade: 2,
    description: "Dodaje 2 redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz.",
  }],
  maneuvers: [w10Maneuver("knightlyMove"), w10Maneuver("steelClad")],
};
const shieldSpecialists = (["shieldAttack", "tailTuck"] as const).map(w10Maneuver).map(maneuver => ({
  ...character, id: maneuver.id, name: maneuver.name, maneuvers: [maneuver],
}));
const preflightFighter = {
  ...shieldFighter,
  id: "preflight-card",
  name: "Wojownik do kontroli",
  apiKeys: ["only-authorized"],
  membershipSnapshot: membershipSnapshot({
    maneuversIds: ["cover", "cover", "unresolved-link"],
    stancesIds: ["assigned-stance"],
  }),
  duelMembership: {
    maneuvers: { resolved: 1, unresolved: 1, duplicates: 1, reverseChecked: 1, directWithoutReverse: 1, outsideDirect: 1 },
    stances: { resolved: 1, unresolved: 0, duplicates: 0, reverseChecked: 0, directWithoutReverse: 0, outsideDirect: 0 },
  },
  maneuvers: [
    ...shieldFighter.maneuvers,
    ...shieldFighter.maneuvers,
    { ...defaultManeuver, id: "reverse-only", name: "Widmowy manewr" },
  ],
  stances: [{ ...character.stances[0], id: "assigned-stance", name: "Postawa przypisana" }],
};
it("uses direct card order for new snapshots regardless of the database join order", () =>
{
  const first = { ...defaultManeuver, id: "first", name: "Pierwszy manewr" };
  const last = { ...defaultManeuver, id: "last", name: "Ostatni manewr" };
  const fighter = {
    ...preflightFighter,
    membershipSnapshot: membershipSnapshot({ maneuversIds: ["first", "missing", "first", "last"] }),
    maneuvers: [last, ...preflightFighter.maneuvers, first],
  };
  const selection = createSelection(fighter.id, fighter.name);
  const a = buildSnapshotFromSelection(fighter, selection);
  const b = buildSnapshotFromSelection({ ...fighter, maneuvers: [...fighter.maneuvers].reverse() }, selection);
  expect(a.maneuvers.map(m => m.id)).toEqual(["first", "last"]);
  expect(b.maneuvers).toEqual(a.maneuvers);
  expect(fighter.maneuvers[0]).toBe(last);
});

const casterSpec = {
  ...defaultPowerSpecification, id: "power-specification", offenses: [defaultPowerOffense, {
    ...defaultPowerOffense, spellDamage: { ...defaultPowerOffense.spellDamage, bonus: 9 },
  }],
};
const caster = {
  ...character, id: "caster", name: "Mag", powers: [{
    ...defaultPower, id: "caster-power", powerSpecificationId: casterSpec.id,
    spells: [{ ...defaultSpell, id: "caster-spell" }],
  }],
};
const devil = {
  ...character, id: "devil", name: "Czart",
  maneuvers: [{
    ...defaultManeuver, name: "Diabelska Kaźń", id: "punish", cooldown: 0, grade: 1,
    tags: ["diabelskie", "ofensywa"], description: "Jeśli masz kość obrażeń w profilu, dodaj jeszcze jedną tego samego rodzaju.",
  }],
  offenses: [
    { ...makeOffense("two", 1, 3), damageBonus: { amount: 1, grade: 3, bonus: 9, isPhantom: false },
      additionalDamageBonus: { amount: 1, grade: 4, bonus: 0, isPhantom: true } },
    { ...makeOffense("one", 1, 3), name: "Drugi profil" },
  ],
};
const gloveFighter = {
  ...character, id: "glove-fighter", name: "Wojownik z blokadą", tags: ["samotny-oręż", "rękawica"],
  defenses: knight.defenses,
  offenses: [character.offenses[0]!, { ...makeOffense("alternate", 1, 4), name: "Inna ofensywa" }],
  maneuvers: [{
    ...defaultManeuver, id: "glove", name: "Chwyt:Blokada", grade: 1, cooldown: 0,
    price: 6, castTime: "Natychmiastowa" as const, description: m10Description("Chwyt:Blokada", 1)!,
    tags: ["samotny-oręż", "defensywa", "siła", "zręczność"],
    structuredRequirements: [
      { kind: "ranked" as const, group: "perks" as const, targetKey: "Wyszkolenie w parowaniu", value: 2 },
      { kind: "rankless" as const, text: "rękawica na drugiej ręce" },
    ],
  }],
};
const perfectionFighter = {
  ...character,
  id: "perfection-fighter",
  name: "Wojownik z Perfekcją",
  maneuvers: [{
    ...defaultManeuver, id: "perfection", name: "Perfekcja", grade: 1, price: 6,
    description: "Możesz używać dwóch postaw naraz przez 2 tury.",
    castTime: "Standardowa" as const, cooldown: 6, tags: ["postawy"],
    structuredRequirements: [{ kind: "count" as const, groups: ["stances" as const], value: 4 }],
  }],
  stances: ["Postawa Wojmistrza", "Testowa postawa A", "Testowa postawa B", "Testowa postawa C"].map((name, index) => ({
    ...character.stances[0], id: `stance-${index}`, name, grade: 1,
  })),
};
const sharpshooter = {
  ...knight,
  id: "sharpshooter",
  name: "Strzelec wyborowy",
  maneuvers: duelRanks.filter(rank =>
    (rank.rule === "jager" && rank.grade === 1) || (rank.rule === "serialShot" && rank.grade === 3) ||
    rank.rule === "sensibleShot",
  ).map(({ rule, name, grade, castTime, cooldown, tags, description, structuredRequirements, historicalReason }) => ({
    ...defaultManeuver, id: rule, name, grade, castTime, cooldown, tags: [...tags], description,
    structuredRequirements: structuredRequirements ? [...structuredRequirements] : undefined,
    ...(historicalReason && { simulatable: false, unsupportedReason: historicalReason }),
  })),
};
const characters = [character, devil, gloveFighter, clawFighter, otherClawFighter, shieldFighter, knight, preflightFighter, caster, perfectionFighter,
  sharpshooter, ...shieldSpecialists];

it("keeps each advanced shot die choice on its selected offense and clears it on a profile change", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() =>
      ({ ...createSelection(sharpshooter.id, sharpshooter.name), attackKind: "rangedPhysical" }));
    return <CombatantPicker title="A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);

  const jager = () => screen.getByRole("combobox", { name: /Jager I.*widmowa kość/ });
  const serial = screen.getByRole("combobox", { name: /Seryjny Strzał III.*widmowa kość/ });
  const sensible = screen.getByRole("combobox", { name: /Rozsądny Strzał.*kość broni/ });
  expect(jager()).toHaveTextContent("k4");
  await user.click(jager());
  await user.click(screen.getByRole("option", { name: "k10 · −3 do trafienia" }));
  await user.click(serial);
  await user.click(screen.getByRole("option", { name: "k8 · −3 do trafienia" }));
  await user.click(sensible);
  await user.click(screen.getByRole("option", { name: "Broń dodatkowa" }));

  await user.click(screen.getByRole("combobox", { name: "Kość tracona przy Zbiciu Ciosu" }));
  await user.click(screen.getByRole("option", { name: "Broń dodatkowa" }));
  const selected = updates.mock.lastCall![0]!;
  expect(buildSnapshotFromSelection(sharpshooter, selected).deflectedWeapon).toBe("secondaryWeapon");
  expect(buildSnapshotFromSelection(sharpshooter, { ...selected, offenseId: "fists" }).deflectedWeapon).toBeUndefined();
  expect(buildSnapshotFromSelection(sharpshooter, selected).advancedShots).toEqual({
    jagerDieGrades: { 1: 5 }, serialShotDieGrades: { 3: 4 }, sensibleShotWeapon: "secondaryWeapon",
  });
  expect(buildSnapshotFromSelection(sharpshooter, { ...selected, offenseId: "fists" }).advancedShots).toBeUndefined();
  expect(buildSnapshotFromSelection(sharpshooter, { ...selected, attackKind: "melee" }).advancedShots).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "Pięści bez broni" }));
  expect(updates.mock.lastCall![0]!.advancedShots).toBeUndefined();
  expect(updates.mock.lastCall![0]!.deflectedWeapon).toBeUndefined();
  expect(jager()).toHaveTextContent("k4");
  expect(screen.queryByRole("combobox", { name: /Rozsądny Strzał.*kość broni/ })).not.toBeInTheDocument();
});

it("keeps the picker's resolved spell offense when capturing the roster for Matchups or Designer", async () =>
{
  const user = userEvent.setup();
  const add = vi.fn<(selection: CombatantSelection) => void>();
  const value = {
    ...createSelection(caster.id, caster.name), attackKind: "rangedMagic" as const,
    spellOffenseSelection: { [caster.powers[0].id]: 1 },
  };
  const picker = () => <CombatantPicker title="Próba" value={value} onChange={vi.fn()}
    addAction={{ label: "Dodaj do macierzy", onAdd: add }} />;
  vi.mocked(usePowerSpecifications).mockReturnValueOnce({ specifications: {}, isLoading: true });
  const { rerender } = render(picker());
  expect(screen.getByRole("button", { name: "Wczytuję ofensywy zaklęć…" })).toBeDisabled();

  rerender(picker());
  await user.click(screen.getByRole("button", { name: "Dodaj do macierzy" }));

  const [picked] = add.mock.calls[0];
  expect(picked).toMatchObject({ characterId: caster.id });
  const { entries } = captureRoster([picked], new Map([[caster.id, caster]]));
  expect(entries[0].spells[0].offense.damageBonus.bonus).toBe(9);
});

const guarded: ModeFamily = {
  name: "Stan wymagający braku tarczy",
  grades: [1, 2],
  tags: [],
  variantsByGrade: {
    1: [],
    // The rank can change in a fight, and the requirement can be nested.
    2: [{ type: "chance", chance: 100, then: [
      { type: "stat", mode: "self", duration: 1, parry: 2, requiresNoShield: true },
    ] }],
  },
};
const ordinary: ModeFamily = {
  name: "Zwykły stan",
  grades: [1],
  tags: [],
  variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, parry: 2 }] },
};
const stateFamilies = [guarded, ordinary, {
  name: "Stan wykluczający dodatkową postawę", grades: [1], tags: [],
  variantsByGrade: { 1: [{ type: "forbidTag" as const, scope: "stances" as const, tag: "defensywa", duration: 0 }] },
}];
const warlord: ModeFamily = {
  name: "Postawa Wojmistrza", grades: [1, 2], warlordGrades: [1, 2], tags: [],
  variantsByGrade: { 1: [], 2: [] },
};
const primaryStance: ModeFamily = {
  name: "Testowa postawa A", grades: [1, 2], tags: ["ofensywa"],
  variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 2 }],
    2: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 3 }] },
};
const secondaryStance: ModeFamily = {
  name: "Testowa postawa B", grades: [1], tags: ["defensywa"],
  variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, reductionBonus: 2 }] },
};
const reverseBan: ModeFamily = {
  name: "Testowa postawa D", grades: [1], tags: [],
  variantsByGrade: { 1: [{ type: "forbidTag", tag: "ofensywa", scope: "stances", duration: 0 }] },
};
const perfectionStances = [primaryStance, secondaryStance, reverseBan, {
  name: "Testowa postawa C", grades: [1], tags: [], variantsByGrade: { 1: [] },
}];

it("offers an optional distinct supported stance and clears it when the state excludes it", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  const stance = selectMode("stance", primaryStance, 1);
  const existing = selectMode("stance", warlord, 2, "defense");
  expect(buildSnapshotFromSelection(perfectionFighter, createSelection(perfectionFighter.id, perfectionFighter.name))
    .maneuvers).toMatchObject([{ warrior: "perfection" }]);
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() => ({
      ...createSelection(perfectionFighter.id, perfectionFighter.name), stance, stanceRepertoire: [existing],
    }));
    return <CombatantPicker title="Próba" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);

  const choice = screen.getByRole("combobox", { name: "Dodatkowa postawa przy Perfekcji" });
  const options = within(choice);
  expect(choice).toHaveValue("");
  expect(options.queryByRole("option", { name: /Testowa postawa [ACD]/ })).not.toBeInTheDocument();
  await user.selectOptions(choice, options.getByRole("option", { name: "Postawa Wojmistrza · ranga 2" }));
  expect(screen.getByText("Wybierz wariant Postawy Wojmistrza.", { exact: true })).toBeVisible();
  await user.selectOptions(screen.getByLabelText("Wariant Postawy Wojmistrza na wejście · Perfekcja"), "attack");
  expect(updates.mock.lastCall?.[0]?.perfectionStance).toMatchObject({ name: warlord.name, warlordChoice: "attack" });
  await user.selectOptions(choice, options.getByRole("option", { name: "Testowa postawa B · ranga 1" }));
  const chosen = updates.mock.lastCall?.[0];
  expect(chosen).toMatchObject({ stance, stanceRepertoire: [existing] });
  expect(buildSnapshotFromSelection(perfectionFighter, chosen!).perfectionStance?.name).toBe(secondaryStance.name);
  expect(screen.getByText("Postawa przy Perfekcji", { exact: true })).toBeVisible();
  await user.type(screen.getByPlaceholderText("Szukaj: stan…"), "Stan wykluczający");
  await user.click(screen.getByRole("button", { name: /^Stan wykluczający dodatkową postawę/ }));
  expect(updates.mock.lastCall?.[0]?.perfectionStance).toBeUndefined();
  expect(choice).toHaveValue("");
  expect(options.queryByRole("option", { name: "Testowa postawa B · ranga 1" })).not.toBeInTheDocument();
});

it("configures Warlord promotion and distinct re-entry choices", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() =>
      ({ ...createSelection(character.id, character.name), stance: selectMode("stance", warlord, 1) }));
    return <CombatantPicker title="A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }

  render(<Picker />);
  const promotion = screen.getByRole("combobox", { name: /Wariant Postawy Wojmistrza przy podniesieniu rangi/ });
  await user.selectOptions(promotion, "attack");
  const latest = () => updates.mock.lastCall![0]!;
  expect(latest().stance).toMatchObject({ baseGrade: 1, warlordChoice: "attack" });
  expect(latest().stance?.variantsByGrade[2]).toMatchObject([{ physicalDamage: 2, reductionBonus: 1 }]);

  const search = screen.getByPlaceholderText("Dodaj postawę…");
  const addWarlord = async (label: RegExp) => {
    await user.type(search, "Wojmistrza");
    await user.click(screen.getByRole("button", { name: label }));
  };
  await addWarlord(/^Postawa Wojmistrza · ranga 2 · obrażenia \+1, redukcja \+2$/);
  await addWarlord(/^Postawa Wojmistrza · ranga 2 · obrażenia \+2, redukcja \+1$/);

  const snapshot = buildSnapshotFromSelection(character, latest());
  expect(snapshot.stance?.warlordChoice).toBe("attack");
  expect(snapshot.stanceOptions?.map(mode => [mode.baseGrade, mode.warlordChoice])).toEqual([[2, "defense"], [2, "attack"]]);
});

it("requires an explicit shield choice for Nagła Zasłona independently of stance", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn();
  const value = createSelection(shieldFighter.id, shieldFighter.name);
  render(<CombatantPicker title="Postać A" value={value} onChange={updates} />);
  const group = screen.getByRole("radiogroup", { name: "Czy postać używa tarczy w tej walce?" });
  expect(within(group).getByRole("radio", { name: "Bez deklaracji" })).toBeChecked();
  expect(screen.getByText(/Nagła Zasłona działa po wybraniu/)).toBeVisible();
  await user.click(within(group).getByRole("radio", { name: "Używa tarczy" }));
  expect(updates).toHaveBeenLastCalledWith(expect.objectContaining({ usesShield: true }));
});

it("asks about shield use only for a state with the requirement and supports changing or clearing the answer", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() =>
      createSelection(character.id, character.name));
    return <CombatantPicker title="Postać A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }

  render(<Picker />);
  const label = "Czy postać używa tarczy w tej walce?";
  const search = screen.getByPlaceholderText("Szukaj: stan…");
  await user.type(search, "stan");
  await user.click(screen.getByRole("button", { name: /Zwykły stan/ }));
  expect(screen.queryByRole("radiogroup", { name: label })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Usuń tryb" }));
  await user.click(screen.getByRole("button", { name: /Stan wymagający braku tarczy/ }));
  const group = screen.getByRole("radiogroup", { name: label });
  const noDeclaration = within(group).getByRole("radio", { name: "Bez deklaracji" });
  expect(noDeclaration).toBeChecked();
  expect(group).toHaveAccessibleDescription(/działa tylko po wybraniu „Nie używa tarczy”/);

  await user.click(within(group).getByRole("radio", { name: "Nie używa tarczy" }));
  expect(updates).toHaveBeenLastCalledWith(expect.objectContaining({ usesShield: false }));
  await user.click(within(group).getByRole("radio", { name: "Używa tarczy" }));
  expect(updates).toHaveBeenLastCalledWith(expect.objectContaining({ usesShield: true }));
  await user.click(noDeclaration);
  expect(updates).toHaveBeenLastCalledWith(expect.objectContaining({ usesShield: undefined }));

  await user.click(screen.getByRole("button", { name: "Usuń tryb" }));
  expect(screen.queryByRole("radiogroup", { name: label })).not.toBeInTheDocument();
});

it("only adds the chosen comparison to the selected physical profile and includes it in the displayed snapshot", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  const value = createSelection(character.id, character.name);
  const { rerender } = render(<CombatantPicker title="A" value={value} onChange={updates} />);
  const field = screen.getByRole("checkbox", { name: /Dolicz Skupienie na Broni/ });
  expect(field).not.toBeChecked();
  await user.click(field);
  const next = updates.mock.lastCall![0]!;
  expect(next.focusOffenseId).toBe("sword");
  const enhanced = buildSnapshotFromSelection(character, next);
  expect(formatSnapshotAttack(enhanced.offenses[0]!)).toBe("2(k8+3)");
  expect(formatSnapshotAttack(buildSnapshotFromSelection(character, value).offenses[0]!)).toBe("2(k8+1)");
  rerender(<SnapshotPerks snapshot={enhanced} />);
  expect(screen.getByText(/łącznie \+4/)).toBeVisible();
  rerender(<CombatantPicker title="A" value={{ ...next, attackKind: "rangedMagic" }} onChange={updates} />);
  expect(screen.queryByRole("checkbox", { name: /Dolicz Skupienie na Broni/ })).toBeNull();
});

it("clears Focus when the fighter declares an unarmed profile and never restores it implicitly", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  const armed = { ...createSelection(character.id, character.name), offenseId: "sword", focusOffenseId: "sword" };
  const view = (value: CombatantSelection) => <CombatantPicker title="A" value={value} onChange={updates} />;
  const { rerender } = render(view(armed));
  const unarmed = () => screen.getByRole("checkbox", { name: "Atakuje bez broni" });
  const focus = () => screen.queryByRole("checkbox", { name: /Dolicz Skupienie na Broni/ });
  expect(focus()).toBeChecked();
  await user.click(unarmed());
  const fists = updates.mock.lastCall![0]!;
  expect(fists.focusOffenseId).toBeUndefined();
  rerender(view(fists));
  expect(focus()).toBeNull();
  await user.click(unarmed());
  rerender(view(updates.mock.lastCall![0]!));
  expect(focus()).not.toBeChecked();
});

it("only enables Focus for the displayed fallback after the user confirms a new selection", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  const stale = { ...createSelection(character.id, character.name), offenseId: "deleted", focusOffenseId: "sword" };
  render(<CombatantPicker title="A" value={stale} onChange={updates} />);
  const field = screen.getByRole("checkbox", { name: /Dolicz Skupienie na Broni/ });
  expect(field).not.toBeChecked();
  expect(buildSnapshotFromSelection(character, stale).warriorPerks?.focusOffenseId).toBeUndefined();
  await user.click(field);
  const next = updates.mock.lastCall![0]!;
  expect(next).toMatchObject({ offenseId: "sword", focusOffenseId: "sword" });
  expect(buildSnapshotFromSelection(character, next).offenses[0]!.leadingWeapon.bonus).toBe(3);
});

it("binds the claws declaration to one melee profile of the selected character", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() =>
      createSelection(clawFighter.id, clawFighter.name));
    return <CombatantPicker title="A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }

  render(<Picker />);
  const label = "Używam szponów";
  const claws = () => screen.getByRole("checkbox", { name: label });
  expect(claws()).not.toBeChecked();
  expect(claws()).toHaveAccessibleDescription(/Do ciosu dolicz po 1/);
  await user.click(claws());
  const declared = updates.mock.lastCall![0]!;
  expect(declared).toMatchObject({ offenseId: "sword", clawsOffenseId: "sword" });
  expect(buildSnapshotFromSelection(clawFighter, declared).clawsOffenseId).toBe("sword");
  expect(buildSnapshotFromSelection(otherClawFighter, declared).clawsOffenseId).toBeUndefined();
  expect(buildSnapshotFromSelection({ ...clawFighter, maneuvers: [] }, declared).clawsOffenseId).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "offense-other" }));
  expect(claws()).not.toBeChecked();
  expect(updates.mock.lastCall![0]!.clawsOffenseId).toBeUndefined();
  await user.click(claws());
  expect(updates).toHaveBeenLastCalledWith(expect.objectContaining({ clawsOffenseId: "other" }));

  await user.click(screen.getByRole("combobox", { name: "Rodzaj ataku" }));
  await user.click(screen.getByRole("option", { name: /Dystans fizyczny/ }));
  expect(screen.queryByRole("checkbox", { name: label })).not.toBeInTheDocument();
  expect(updates.mock.lastCall![0]!.clawsOffenseId).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Rodzaj ataku" }));
  await user.click(screen.getByRole("option", { name: "Dystans magiczny" }));
  expect(screen.queryByRole("checkbox", { name: label })).not.toBeInTheDocument();

  await user.click(screen.getByRole("combobox", { name: "Rodzaj ataku" }));
  await user.click(screen.getByRole("option", { name: "Zwarcie" }));
  expect(claws()).not.toBeChecked();
  await user.click(claws());
  await user.click(screen.getByRole("button", { name: "Zmień" }));
  await user.click(screen.getByRole("button", { name: otherClawFighter.name }));
  expect(claws()).not.toBeChecked();

  await user.click(screen.getByRole("button", { name: "Zmień" }));
  await user.click(screen.getByRole("button", { name: character.name }));
  expect(screen.queryByRole("checkbox", { name: label })).not.toBeInTheDocument();
});

it("shows both hands and each flat pool separately", () =>
{
  const sword = makeOffense("sword", 2, 4, 1);
  sword.secondaryWeapon = makeOffense("dagger", 1, 3, 2).leadingWeapon;
  sword.damageBonus = { amount: 2, grade: 3, isPhantom: false, bonus: 3 };
  sword.additionalDamageBonus = { amount: 0, grade: 0, isPhantom: false, bonus: -1 };
  expect(formatSnapshotAttack(sword)).toBe("2(k8+1) + 1k6+2 + 2k6+3 -1");
});

it("also asks before a possible change into a guarded stance", () =>
{
  const value = { ...createSelection(character.id, character.name), stanceRepertoire: [{ ...guarded, baseGrade: 1 }] };
  render(<CombatantPicker title="Postać A" value={value} onChange={vi.fn()} />);
  expect(screen.getByRole("radiogroup", { name: /Czy postać używa tarczy/ })).toBeVisible();
});

it.each(shieldSpecialists)("offers shield use for $id", async fighter =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  const selection = createSelection(fighter.id, fighter.name);
  render(<CombatantPicker title="A" value={selection} onChange={updates} />);
  const group = screen.getByRole("radiogroup", { name: /Czy postać używa tarczy/ });
  expect(group).toHaveAccessibleDescription(new RegExp(fighter.maneuvers[0]!.name));
  await user.click(within(group).getByRole("radio", { name: "Używa tarczy" }));
  expect(buildSnapshotFromSelection(fighter, updates.mock.lastCall![0]!).usesShield).toBe(true);
});

it("keeps the knight's explicit hand on one melee profile and passes heavy armor to the snapshot", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() => createSelection(knight.id, knight.name));
    return <CombatantPicker title="A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);

  const armor = screen.getByRole("checkbox", { name: "Używa ciężkiej zbroi" });
  const weapon = () => screen.getByRole("combobox", { name: "Broń dla Rycerskiego Ruchu" });
  const latest = () => updates.mock.lastCall![0]!;
  expect(armor).not.toBeChecked();
  expect(weapon()).toHaveTextContent("Automatycznie");
  await user.click(armor);
  await user.click(weapon());
  await user.click(screen.getByRole("option", { name: "Broń dodatkowa" }));
  const knightSnapshot = buildSnapshotFromSelection(knight, latest());
  expect(knightSnapshot).toMatchObject({ knightWeapon: "secondaryWeapon", usesHeavyArmor: true });
  expect(buildSnapshotFromSelection(knight, { ...latest(), attackKind: "rangedPhysical" }).knightWeapon).toBeUndefined();
  expect(buildSnapshotFromSelection(knight, { ...latest(), offenseId: "fists" }).knightWeapon).toBeUndefined();
  expect(buildSnapshotFromSelection(character, latest()).usesHeavyArmor).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "Pięści bez broni" }));
  expect(screen.queryByRole("combobox", { name: "Broń dla Rycerskiego Ruchu" })).not.toBeInTheDocument();
  expect(latest().knightWeapon).toBeUndefined();
  expect(armor).toBeChecked();
  await user.click(armor);
  expect(buildSnapshotFromSelection(knight, latest()).usesHeavyArmor).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "offense-two-weapons" }));
  expect(weapon()).toHaveTextContent("Automatycznie");
});

it("requires a fresh unarmed declaration for each selected melee offense regardless of its name", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() =>
      ({ ...createSelection(knight.id, knight.name), offenseId: "fists" }));
    return <CombatantPicker title="A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);

  const unarmed = () => screen.getByRole("checkbox", { name: "Atakuje bez broni" });
  const latest = () => updates.mock.lastCall![0]!;
  expect(unarmed()).not.toBeChecked();
  await user.click(screen.getByText("Premia przeciw nieuzbrojonemu"));
  const advantage = screen.getByRole("combobox", { name: "Dodatkowa kość przeciw nieuzbrojonemu" });
  expect(advantage).toHaveTextContent("Automatycznie");
  await user.click(advantage);
  expect(screen.getByRole("option", { name: "Kość obrażeń" })).toHaveAttribute("aria-disabled", "true");
  await user.click(screen.getByRole("option", { name: "Kość broni" }));
  expect(latest().unarmedAdvantage).toBe("weapon");
  expect(buildSnapshotFromSelection(knight, latest()).unarmedAdvantage).toBe("weapon");
  await user.click(unarmed());
  expect(screen.queryByText("Premia przeciw nieuzbrojonemu")).not.toBeInTheDocument();
  expect(unarmed()).toHaveAccessibleDescription(/Deklaracja dotyczy tylko wybranej ofensywy/);
  expect(latest().unarmedAdvantage).toBeUndefined();
  const fistSelection = latest();
  expect(buildSnapshotFromSelection(knight, fistSelection).unarmedOffenseId).toBe("fists");
  expect(buildSnapshotFromSelection(knight, { ...fistSelection, offenseId: "two-weapons" }).unarmedOffenseId).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "offense-two-weapons" }));
  expect(unarmed()).not.toBeChecked();
  await user.click(unarmed());
  expect(buildSnapshotFromSelection(knight, latest()).unarmedOffenseId).toBe("two-weapons");
  await user.click(screen.getByRole("combobox", { name: "Rodzaj ataku" }));
  await user.click(screen.getByRole("option", { name: /Dystans fizyczny/ }));
  expect(screen.queryByRole("checkbox", { name: "Atakuje bez broni" })).not.toBeInTheDocument();
  expect(latest().unarmedOffenseId).toBeUndefined();
});

it("keeps authored martial bonuses by default and binds additions to their chosen profiles", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() =>
      ({ ...createSelection(knight.id, knight.name), offenseId: "fists" }));
    return <CombatantPicker title="A" value={selection} onChange={(next) => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);

  await user.click(screen.getByRole("checkbox", { name: "Atakuje bez broni" }));
  await user.click(screen.getByText("Premie Walki Wręcz", { exact: true }));
  const parry = screen.getByRole("checkbox", { name: "Dolicz Walkę Wręcz do parowania" });
  const damage = screen.getByRole("checkbox", { name: "Dolicz Walkę Wręcz do obrażeń" });
  const conditional = screen.getByRole("checkbox", { name: "Dolicz premię Defensywnej walki wręcz przeciw nieuzbrojonemu (+2)" });
  const latest = () => updates.mock.lastCall![0]!;
  expect(parry).not.toBeChecked();
  expect(damage).not.toBeChecked();
  expect(conditional).not.toBeChecked();
  expect(buildSnapshotFromSelection(knight, latest())).not.toHaveProperty("addMartialParry");

  await user.click(parry);
  await user.click(damage);
  expect(screen.getByText(/Przeciw uzbrojonemu odejmie 2 od parowania/)).toBeInTheDocument();
  await user.click(conditional);
  expect(screen.getByText(/Przeciw atakom bez broni Lab doliczy 2 do parowania/)).toBeInTheDocument();
  expect(buildSnapshotFromSelection(knight, latest())).toMatchObject({
    addMartialParry: true, addMartialDamage: true, defensiveMartialMissing: true,
  });

  await user.click(screen.getByRole("combobox", { name: "Obrona" }));
  await user.click(screen.getByRole("option", { name: "defense-alternate" }));
  expect(parry).not.toBeChecked();
  expect(conditional).not.toBeChecked();
  expect(damage).toBeChecked();
  expect(buildSnapshotFromSelection(knight, latest())).toMatchObject({ defaultDefenseId: "alternate", addMartialDamage: true });

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "offense-two-weapons" }));
  expect(screen.queryByText("Premie Walki Wręcz", { exact: true })).not.toBeInTheDocument();
  expect(latest().addMartialDamage).toBeUndefined();
});

it.each([
  { usesShield: undefined, expectedDamage: 3 },
  { usesShield: true, expectedDamage: 3 },
  { usesShield: false, expectedDamage: 1 },
])("preserves usesShield=$usesShield through snapshot JSON and replay", ({ usesShield, expectedDamage }) =>
{
  const a = buildSnapshotFromSelection(character, {
    ...createSelection(character.id, character.name),
    usesShield,
    state: { name: guarded.name, baseGrade: 1, variantsByGrade: {
      1: [{ type: "stat", mode: "self", duration: 1, parry: 2, requiresNoShield: true }],
    } },
  });
  const offense = makeOffense("opponent", 0, 0);
  const b = makeSnapshot("opponent", {
    initiativeValue: 40,
    offense: { ...offense, damageBonus: { ...offense.damageBonus, bonus: 3 } },
  });
  const configuration: SavedSimulationConfiguration = {
    rulesVersion: COMBAT_RULES_VERSION, a, b, count: 1, seedStart: 17, maxRounds: 1,
  };

  const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(configuration));
  expect(restored.a.usesShield).toBe(usesShield);
  const replay = reproduceFight(restored, restored.seedStart);
  expect(replay).toEqual(reproduceFight(configuration, configuration.seedStart));
  expect(replay.events.find(event => event.kind === "attack" && event.actorId === b.id))
    .toMatchObject({ raw: 3, dealt: expectedDamage });
});

it("reports direct card assignments separately from chosen modes and current omissions", async () =>
{
  const user = userEvent.setup();
  const onChange = vi.fn();
  const selection = {
    ...createSelection(preflightFighter.id, preflightFighter.name),
    state: selectMode("state", ordinary, 1),
  };
  const { rerender } = render(<CombatantPicker title="Dodaj postać" value={selection} onChange={onChange} />);
  const preflight = within(screen.getByRole("region", { name: "Przed walką · Wojownik do kontroli" }));

  expect(preflight.getByText("Przypisania na karcie")).toBeInTheDocument();
  expect(preflight.getAllByText("rozpoznane 1")).toHaveLength(2);
  expect(preflight.getByText(/nierozpoznane 1/)).toBeInTheDocument();
  expect(preflight.getByText(/powtórzone odwołania 1/)).toBeInTheDocument();
  expect(preflight.getByText(/brak powiązania zwrotnego 1/)).toBeInTheDocument();
  expect(preflight.getByText(/poza przypisaniami karty 1/)).toBeInTheDocument();
  expect(preflight.getByText(/sprawdzone powiązania zwrotne 0\/1/)).toBeInTheDocument();
  expect(preflight.getByText("Zwykły stan · ranga 1")).toBeInTheDocument();
  expect(preflight.queryByText("Postawa przypisana")).not.toBeInTheDocument();

  const list = preflight.getByRole("button", { name: /Manewry i atuty widoczne w profilu/ });
  await user.click(list);
  expect(preflight.getByText(/Manewr · Nagła Zasłona/)).toBeVisible();
  expect(preflight.queryByText(/Widmowy manewr/)).not.toBeInTheDocument();
  await user.click(list);
  await user.click(preflight.getByText("Zakres reguł · pominięte 1 · częściowe 0"));
  expect(preflight.getByText(/Nagła Zasłona wymaga używanej tarczy/)).toBeInTheDocument();
  expect(preflight.queryByText(/Widmowy manewr/)).not.toBeInTheDocument();
  expect(preflight.getByText("Nagła Zasłona 1")).toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();

  const snapshot = buildSnapshotFromSelection(preflightFighter, selection);
  expect(snapshot.maneuvers.map(m => m.id)).toEqual(["cover"]);
  expect(JSON.stringify(snapshot)).not.toMatch(/duelMembership|membershipSnapshot|unresolved-link|only-authorized|reverse-only/);
  expect(preflightFighter.maneuvers).toHaveLength(3);

  rerender(<CombatantPicker title="Dodaj postać" value={{ ...selection, usesShield: true }} onChange={onChange} />);
  expect(preflight.queryByText(/Nagła Zasłona wymaga używanej tarczy/)).not.toBeInTheDocument();
});

it("keeps an older or incomplete character projection distinguishable from a clean card", () =>
{
  const selection = createSelection(shieldFighter.id, shieldFighter.name);
  render(<CombatantPicker title="Postać A" value={selection} onChange={vi.fn()} />);
  const preflight = within(screen.getByRole("region", { name: "Przed walką · Wojownik z tarczą" }));
  expect(preflight.getByText("Brak danych o powiązaniach na karcie.")).toBeInTheDocument();
  expect(preflight.getByText(/pominięte 1/)).toBeInTheDocument();

  const incomplete = { ...preflightFighter, duelMembership: { stances: preflightFighter.duelMembership.stances } };
  expect(buildSnapshotFromSelection(incomplete, createSelection(incomplete.id, incomplete.name)).maneuvers).toHaveLength(3);
});

it("binds Diabelska Kaźń to the selected damage pool on one profile", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(() => createSelection(devil.id, devil.name));
    return <CombatantPicker title="A" value={selection} onChange={next => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);
  const field = "Kość dla Diabelskiej Kaźni";
  const latest = () => updates.mock.lastCall![0]!;
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(screen.getByRole("option", { name: "Dodatkowa · k8 widmowa" }));
  expect(buildSnapshotFromSelection(devil, latest()).devilPool).toBe("additionalDamageBonus");
  expect(buildSnapshotFromSelection(devil, { ...latest(), attackKind: "rangedMagic" }).devilPool).toBeUndefined();
  expect(buildSnapshotFromSelection(devil, { ...latest(), offenseId: "one" }).devilPool).toBeUndefined();
  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "Drugi profil" }));
  expect(latest().devilPool).toBeUndefined();
  expect(screen.queryByRole("combobox", { name: field })).not.toBeInTheDocument();
});

it("requires a declared glove and clears the trait when changing profiles or characters", async () =>
{
  const user = userEvent.setup();
  const updates = vi.fn<(selection: CombatantSelection | null) => void>();
  const initial = createSelection(gloveFighter.id, gloveFighter.name);
  function Picker()
  {
    const [selection, setSelection] = useState<CombatantSelection | null>(initial);
    return <CombatantPicker title="A" value={selection} onChange={next => {
      updates(next);
      setSelection(next);
    }} />;
  }
  render(<Picker />);
  const label = "Chwyt:Blokada · rękawica na drugiej ręce";
  const field = () => screen.getByRole("combobox", { name: label });
  const latest = () => updates.mock.lastCall![0]!;
  expect(field()).toHaveTextContent("Bez rękawicy");
  expect(buildSnapshotFromSelection(gloveFighter, initial).gloveGuard).toBeUndefined();

  await user.click(field());
  await user.click(screen.getByRole("option", { name: "Rękawica · Siła" }));
  expect(buildSnapshotFromSelection(gloveFighter, latest()).gloveGuard).toBe("strength");
  expect(buildSnapshotFromSelection(gloveFighter, { ...latest(), characterId: character.id }).gloveGuard).toBeUndefined();

  await user.click(screen.getByRole("combobox", { name: "Ofensywa" }));
  await user.click(screen.getByRole("option", { name: "Inna ofensywa" }));
  expect(field()).toHaveTextContent("Bez rękawicy");

  await user.click(field());
  await user.click(screen.getByRole("option", { name: "Rękawica · Zręczność" }));
  expect(buildSnapshotFromSelection(gloveFighter, latest()).gloveGuard).toBe("dexterity");

  await user.click(screen.getByRole("combobox", { name: "Obrona" }));
  await user.click(screen.getByRole("option", { name: "defense-alternate" }));
  expect(field()).toHaveTextContent("Bez rękawicy");

  await user.click(field());
  await user.click(screen.getByRole("option", { name: "Rękawica · Zręczność" }));
  await user.click(screen.getByRole("button", { name: /^Zmień$/ }));
  await user.click(screen.getByRole("button", { name: gloveFighter.name }));
  expect(field()).toHaveTextContent("Bez rękawicy");
});
