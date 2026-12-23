import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { createDefaultBuffProfile, createDefaultStanceModifierProfile } from "@/domain/characters/buffs/BuffProfile";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { buildSnapshotFromSelection, createSelection } from "./combatantSelection";
import { CombatantStatsCard } from "./CombatantStatsCard";

it("shows only the active scenario sources and explains a state excluding Warlord", () => {
  const ordinaryBuff = { ...createDefaultBuffProfile(), id: "ordinary", name: "Wzmocnienie scenariusza" };
  ordinaryBuff.defense.parry = 2;
  ordinaryBuff.defense.resistance = 3;
  ordinaryBuff.offense.damageBonus.bonus = 4;
  const linked = { ...createDefaultStanceModifierProfile(), id: "linked", name: "Profil z karty" };
  linked.defense.parry = 50;
  const character = {
    ...CreateEmptyCharacter({ name: "Postać A", shortName: "A", description: "", tags: [] }),
    buffProfiles: [ordinaryBuff],
    stanceModifierProfiles: [linked],
    activeStanceModifierProfileIds: [linked.id],
  };
  const selection = {
    ...createSelection(character.id, character.name),
    activeBuffProfileIds: [ordinaryBuff.id],
    stance: selectMode("stance", {
      name: "Postawa Wojmistrza", tags: ["obronna"], grades: [2], warlordGrades: [2], variantsByGrade: { 2: [] },
    }, 2, "defense"),
    state: selectMode("state", {
      name: "Amok", tags: [], grades: [1],
      variantsByGrade: { 1: [
        { type: "forbidTag", tag: "obronna", scope: "stances", duration: 0 },
        { type: "stat", mode: "self", duration: 1, resistance: 1 },
      ] },
    }, 1),
  };
  const snapshot = buildSnapshotFromSelection(character, selection);
  render(<CombatantStatsCard title="Statystyki A" snapshot={snapshot} character={character} selection={selection} />);

  fireEvent.click(screen.getByRole("button", { name: /Statystyki A/ }));
  fireEvent.click(screen.getByText("Rozbicie obrony"));
  fireEvent.click(screen.getByText("Rozbicie obrażeń"));
  expect(screen.getByText(/Wzmocnienie scenariusza · parowanie \+2 · odporność \+3/)).toBeVisible();
  expect(screen.getByText(/Wzmocnienie scenariusza → obrażenia \+4/)).toBeVisible();
  expect(screen.queryByText(/Profil z karty/)).not.toBeInTheDocument();
  const modes = screen.getByRole("region", { name: "Tryby zadeklarowane" });
  expect(within(modes).getByText("odporność +1")).toBeVisible();
  expect(within(modes).getByText(/Stan wyklucza tę postawę/)).toBeVisible();
});
