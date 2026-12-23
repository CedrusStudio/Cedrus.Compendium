import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { w10WarriorManeuverReviews, w12WarriorManeuverReviews } from "../src/domain/combat-lab/engine/warriorManeuvers";
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from "./fixtures";
import { expectPageFits } from "./layout";

test("S2 reviews shooting and equipment before adding and carries declared profiles into the Designer", async ({ page }, testInfo) => {
  await mockApplication(page);
  const base = fixtureCharacter();
  const steadyShot = w12WarriorManeuverReviews.find(rank => rank.rule === "steadyShot")!;
  const steelClad = w10WarriorManeuverReviews.find(rank => rank.rule === "steelClad")!;
  const shieldAttack = w10WarriorManeuverReviews.find(rank => rank.rule === "shieldAttack")!;
  const maneuver = (rank: typeof steadyShot) => ({
    ...base.maneuvers[0], id: rank.rule, name: rank.name, grade: rank.grade,
    cooldown: rank.cooldown, castTime: rank.castTime, description: rank.original, effects: [],
    structuredRequirements: rank.structuredRequirements,
  });
  const shooting = {
    ...base.offenses[0], id: "crossbow", name: "Kusza · wariant strzelecki",
    leadingWeapon: { ...base.offenses[0].leadingWeapon, amount: 2, grade: 4, bonus: 3 },
    damageBonus: { amount: 0, grade: 0, bonus: 7, isPhantom: false },
  };
  const archer = {
    ...base, tags: ["dystansowy", "kusznik"], defaultOffenseId: "sword",
    offenses: [{ ...shooting, id: "sword", name: "Miecz" }, shooting],
    maneuvers: [maneuver(steadyShot)], maneuversIds: [steadyShot.rule],
  };
  const knight = {
    ...base, id: opponentId, name: "Borowit z Południowej Strażnicy", shortName: "Borowit",
    defenses: [{ ...base.defenses[0], block: 11, protection: 5 }],
    maneuvers: [maneuver(steelClad), maneuver(shieldAttack)], maneuversIds: [steelClad.rule, shieldAttack.rule],
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: archer }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: knight }));
  await page.route("**/characters/by-ids*", route => route.fulfill({ json: [archer, knight] }));
  const writes: string[] = [];
  page.on("request", request => {
    if (["PUT", "PATCH", "DELETE"].includes(request.method())) writes.push(request.url());
  });

  await page.goto("/combat-lab");
  const mobile = page.getByRole("combobox", { name: "Widok laboratorium" });
  if (await mobile.isVisible()) {
    await mobile.click();
    await page.getByRole("option", { name: "Matchupy", exact: true }).click();
  } else {
    await page.getByRole("tab", { name: "Matchupy", exact: true }).click();
  }
  await page.getByRole("button", { name: characterName, exact: true }).click();
  const archerPreview = page.getByRole("region", { name: `Sprawdź profil · ${characterName}` });
  await expect(archerPreview).toContainText("Zwarcie");
  await expect(archerPreview).toContainText("Miecz");
  await expect(archerPreview).toContainText("fizyczny strzał");
  await archerPreview.getByRole("button", { name: /Wybierz fizyczny strzał/ }).click();
  await expect(archerPreview).toContainText("Dystans fizyczny (łuk/kusza)");
  await expect(archerPreview).toContainText("Kusza · wariant strzelecki");
  await expect(archerPreview.getByRole("button", { name: /Wybierz fizyczny strzał/ })).toHaveCount(0);
  await archerPreview.getByRole("button", { name: "Dodaj do macierzy" }).click();

  await page.getByRole("button", { name: knight.name, exact: true }).click();
  const knightPreview = page.getByRole("region", { name: `Sprawdź profil · ${knight.name}` });
  await expect(knightPreview).toContainText("Zapisany blok (11)");
  await expect(knightPreview).toContainText("Ochrona na start · 5");
  await knightPreview.getByRole("radio", { name: "Używa tarczy", exact: true }).click();
  await knightPreview.getByRole("checkbox", { name: "Używa ciężkiej zbroi" }).click();
  await expect(knightPreview).toContainText("Ochrona na start · 5");
  await expectPageFits(page);
  await knightPreview.getByRole("button", { name: "Dodaj do macierzy" }).click();

  await page.getByRole("button", { name: "Porównaj w Projektancie", exact: true }).click();
  await page.getByText("Sprawdź karty przed porównaniem", { exact: true }).click();
  await expect(page.getByRole("region", { name: `Przed walką · ${characterName}` })).toContainText("Dystans fizyczny (łuk/kusza)");
  await expect(page.getByRole("region", { name: `Przed walką · ${knight.name}` })).toContainText("Ochrona na start · 5");
  await expectPageFits(page);

  await page.getByLabel("Liczba par").fill("2");
  await page.getByRole("button", { name: "Porównaj warianty", exact: true }).click();
  const result = page.getByRole("region", { name: "Ostatnie zakończone porównanie" });
  const download = page.waitForEvent("download");
  await result.getByRole("button", { name: "Pobierz porównanie JSON" }).click();
  const saved = testInfo.outputPath("profiles.json");
  await (await download).saveAs(saved);
  const { input } = JSON.parse(await readFile(saved, "utf8"));
  expect(input.subject).toMatchObject({ attackKind: "rangedPhysical", defaultOffenseId: shooting.id });
  expect(input.subject.offenses.find((offense: { id: string }) => offense.id === shooting.id).damageBonus.bonus).toBe(7);
  expect(input.opponent).toMatchObject({ usesShield: true, usesHeavyArmor: true, defenses: [{ protection: 5, block: 11 }] });
  expect(input).not.toHaveProperty("profileReviews");
  expect(writes).toEqual([]);
});
