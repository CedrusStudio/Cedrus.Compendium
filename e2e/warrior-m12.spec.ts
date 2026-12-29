import { expect, test } from "@playwright/test";
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from "./fixtures";
import { expectPageFits } from "./layout";
import { runScriptedDuel } from "./scriptedDuel";
import { designerExamples } from "../src/domain/combat-lab/analysis/designer/examples";
import { exportStudy } from "../src/domain/combat-lab/analysis/designer/receipt";
import { runStudy } from "../src/domain/combat-lab/analysis/designer/study";
import { toManeuverDefinition } from "../src/domain/combat-lab/effects/ManeuverDefinition";
import { duelRanks } from "../src/domain/combat-lab/engine/duelRules";
import { duelManeuver } from "../src/domain/combat-lab/engine/ruleCoverage";

const rank = duelRanks.find(r => r.rule === "jager" && r.grade === 1)!;
const maneuver = {
  id: "m12-jager", name: rank.name, grade: 1, price: 4, description: rank.description, cooldown: rank.cooldown,
  castTime: rank.castTime, tags: [...rank.tags], structuredRequirements: [...(rank.structuredRequirements ?? [])],
  simulatable: false, unsupportedReason: rank.historicalReason, replaces: [], effects: [],
};

test("M12 finds a reviewed Jager, uses one chosen die and replays its Designer comparison locally", async ({ page }) =>
{
  await mockApplication(page);
  const base = fixtureCharacter();
  const foe = "Borowit z Południowej Strażnicy";
  const high = { grade: 3, value: 30, bonus: 0, testBonus: 0 };
  const attack = {
    ...base.offenses[0], id: "bow", name: "Łuk",
    leadingWeapon: { amount: 1, grade: 3, bonus: 3, isPhantom: false, critical: { range: 0, power: 0 } },
  };
  await page.route("**/api/search", route => route.request().postDataJSON().entity === "maneuver"
    ? route.fulfill({ json: [maneuver] }) : route.fallback());
  await page.route("**/api/search/" + characterId + "*", route => route.fulfill({ json: {
    ...base, maneuvers: [maneuver], maneuversIds: [maneuver.id], offenses: [attack], defaultOffenseId: attack.id,
    attributes: { ...base.attributes, initiative: high, precision: high },
  } }));
  await page.route("**/api/search/" + opponentId + "*", route => route.fulfill({ json: {
    ...base, id: opponentId, name: foe, shortName: "Borowit", maneuvers: [], maneuversIds: [],
  } }));

  await page.goto("/compendium/maneuvers?search=Jager");
  await expect(page.getByRole("textbox", { name: "Szukaj po nazwie..." })).toHaveValue("Jager");
  await expect(page.getByText("Reguła Combat Lab", { exact: true }).first()).toBeVisible();
  await expectPageFits(page);

  await page.goto("/combat-lab");
  await page.getByRole("button", { name: characterName, exact: true }).first().click();
  await page.getByRole("button", { name: foe, exact: true }).last().click();
  await page.getByRole("combobox", { name: "Rodzaj ataku" }).first().click();
  await page.getByRole("option", { name: "Dystans fizyczny (łuk/kusza)" }).click();
  const choice = page.getByRole("combobox", { name: /Jager I · widmowa kość/ });
  await choice.click();
  await page.getByRole("option", { name: "k10 · −3 do trafienia" }).click();
  await expect(choice).toContainText("k10");
  await expectPageFits(page);
  await runScriptedDuel(page, maneuver.name);
  const log = page.getByRole("region", { name: "Dziennik walki" });
  await expect(log.getByRole("listitem").filter({ hasText: /Jager.*kara do trafienia 3.*widmowa k10 →/ }).first())
    .toBeVisible({ timeout: 30_000 });
  await expectPageFits(page);

  const [subject, opponent] = designerExamples();
  subject.attackKind = "rangedPhysical";
  subject.advancedShots = { jagerDieGrades: { 1: 5 } };
  subject.maneuvers = [duelManeuver(toManeuverDefinition(maneuver))];
  subject.precision = high;
  const study = runStudy({
    subject, opponent, source: "examples", policyA: "value", policyB: "value",
    seedStart: 0, count: 8, maxRounds: 8, change: { kind: "protection", delta: 1 },
  });
  const receipt = exportStudy({ study, note: "Jager k10" });
  const mobile = (page.viewportSize()?.width ?? 1440) < 640;
  if (mobile) await page.getByRole("combobox", { name: "Widok laboratorium" }).click();
  await page.getByRole(mobile ? "option" : "tab", { name: "Projektant", exact: true }).click();
  await page.getByLabel("Plik porównania").setInputFiles({
    name: "jager.json", mimeType: "application/json", buffer: Buffer.from(receipt),
  });
  const result = page.getByRole("region", { name: "Ostatnie zakończone porównanie" });
  await expect(result).toContainText("Odtworzono z pliku");
  await result.getByRole("button", { name: /^Liczba rund · .*Otwórz powtórkę/ }).first().click();
  await expect(result.getByRole("heading", { name: "Powtórka porównawcza" })).toBeVisible();
  await expectPageFits(page);
});
