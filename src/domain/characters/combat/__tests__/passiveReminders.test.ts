import { describe, expect, it } from "vitest";
import { defaultPerk } from "../../Perk";
import { readEventPerks } from "../complexRules";
import { m6EditorialWording } from "../m6EditorialWording";
import { groupCombatPassives, manualCombatEffect } from "../passiveReminders";
import { perkWording } from "../perkWording";

describe("combat reminders", () => {
  it("uses only reviewed effects, leaves edited duplicates searchable and shows the highest valid rank once", () => {
    const steel = { ...defaultPerk, id: "steel", name: "Stalowy Opór", grade: 3, description: perkWording("Stalowy Opór", 3)!.revised };
    const custom = { ...steel, id: "custom", description: "Inny warunek" };
    const lower = { ...steel, id: "lower", grade: 2, description: perkWording(steel.name, 2)!.original };
    const followUp = { ...steel, id: "doubles", name: "Cios za ciosem", description: perkWording("Cios za ciosem", 3)!.revised };
    const loss = { ...steel, id: "loss", name: "Czyrakownik", grade: 1, description: m6EditorialWording("Perk", "Czyrakownik", 1)!.revised };
    const perks = [steel, custom, lower, followUp, loss];
    const { ranks } = readEventPerks(perks);
    expect(manualCombatEffect(steel)).toMatchObject({ trigger: "winForcedStrengthContest", amount: 3 });
    expect(manualCombatEffect(custom)).toBeUndefined();
    expect(groupCombatPassives(perks, ranks)).toEqual({ automatic: [followUp], reminders: [loss], remaining: [custom, lower] });
  });
});
