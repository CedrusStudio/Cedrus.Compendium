import { render, screen } from "@testing-library/react";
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
});
