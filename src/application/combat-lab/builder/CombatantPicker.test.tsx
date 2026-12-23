import { defaultPerk } from "@/domain/characters/Perk";
import { defaultManeuver } from "@/domain/characters/combat/Maneuver";
import { SnapshotPerks, formatSnapshotAttack } from "./SnapshotAttack";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CombatantPicker } from "@/application/combat-lab/builder/CombatantPicker";
import { buildSnapshotFromSelection, createSelection, type CombatantSelection } from "@/application/combat-lab/builder/combatantSelection";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import type { ModeFamily } from "@/domain/combat-lab/effects/ModeDefinition";
import { makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";

vi.mock("@/application/characters/hooks/useSearchCharactersSummary", () => ({
  useSearchCharactersSummary: () => ({ characters }),
}));
vi.mock("@/application/combat-lab/hooks/useCharacterById", () => ({
  useCharacterById: (id?: string) => ({ character: characters.find(candidate => candidate.id === id) }),
}));
vi.mock("@/application/combat-lab/hooks/usePowerSpecifications", () => ({
  usePowerSpecifications: () => ({ specifications: {} }),
}));
vi.mock("@/application/combat-lab/hooks/useModeFamilies", () => ({
  useModeFamilies: (kind: string) => ({ families: kind === "state" ? stateFamilies : [] }),
}));

const character = {
  ...CreateEmptyCharacter({ name: "Próbna postać", shortName: "Próbna", description: "", tags: [] }),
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
const characters = [character, clawFighter, otherClawFighter, shieldFighter];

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
const stateFamilies = [guarded, ordinary];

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
