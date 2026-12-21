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
  useSearchCharactersSummary: () => ({ characters: [character] }),
}));
vi.mock("@/application/combat-lab/hooks/useCharacterById", () => ({
  useCharacterById: () => ({ character }),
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
};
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
