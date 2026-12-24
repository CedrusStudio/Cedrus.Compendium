import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { buildSnapshotFromSelection, createSelection, createTempBuff } from "../../builder/combatantSelection";
import { DesignerPanel } from "./DesignerPanel";

describe("profile limits before Designer starts", () =>
{
  it("explains an excessive temporary die rank before creating a comparison", () =>
  {
    const character = CreateEmptyCharacter({ name: "Próba", shortName: "Próba", description: "", tags: [] });
    const selection = createSelection(character.id, character.name);
    selection.extraBuffProfiles.push(createTempBuff("diceGrade", 101 - character.offenses[0].leadingWeapon.grade));
    const subject = buildSnapshotFromSelection(character, selection);
    const [, opponent] = designerExamples();
    render(<DesignerPanel roster={{ source: "roster", entries: [subject, opponent], policy: "balanced", count: 1 }} />);

    expect(screen.getByText(/Postać A · atak 1 · broń główna · ranga.*101.*100/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Porównaj warianty" })).toBeDisabled();
    expect(screen.queryByText("Przeliczam walki…")).toBeNull();
  });

  it("only offers price pairs that retain the Aegis essence source", () =>
  {
    const [profile, opponent] = designerExamples();
    const [strike] = profile.maneuvers;
    const aegis = {
      ...strike, id: "aegis", name: "Diabelska Egida", warrior: "devilAegis", effects: [],
      castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa", essence: 10 },
    } as const;
    const grant = {
      ...strike, id: "grant", name: "Źródło esencji",
      effects: [{ type: "resource", resource: "essence", delta: 10 }],
    } as const;
    const subject = { ...profile, maneuvers: [{ ...aegis, effects: [] }, { ...grant, effects: [...grant.effects] }, strike] };
    render(<DesignerPanel roster={{ source: "roster", entries: [subject, opponent], policy: "balanced", count: 1 }} />);

    fireEvent.click(screen.getByRole("button", { name: "Cena manewrów" }));
    const baseline = screen.getByRole("combobox", { name: "Manewr bazowy" });
    const variant = screen.getByRole("combobox", { name: "Manewr na wymianę" });
    expect(baseline).toHaveValue(aegis.id);
    expect(variant).toHaveValue(strike.id);
    expect(within(variant).queryByRole("option", { name: /Źródło esencji/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Porównaj warianty" })).toBeEnabled();

    fireEvent.change(baseline, { target: { value: grant.id } });
    expect(variant).toHaveValue(strike.id);
    expect(within(variant).queryByRole("option", { name: /Diabelska Egida/ })).toBeNull();
  });
});
