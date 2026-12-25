import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { characterName, fixtureCharacter, mockApplication, opponentId } from "./fixtures";
import { expectPageFits } from "./layout";

async function openTab(page: Page, name: string)
{
  const mobile = (page.viewportSize()?.width ?? 1440) < 640;
  if (mobile) await page.getByRole("combobox", { name: "Widok laboratorium" }).click();
  await page.getByRole(mobile ? "option" : "tab", { name, exact: true }).click();
}

test("W15 compares copies, follows a chart to a seed and verifies local decisions", async ({ page, browserName }, testInfo) =>
{
  test.slow(browserName === "webkit", "WebKit runs the full multi-step journey in one browser context");
  await mockApplication(page);
  await page.goto("/combat-lab");
  await openTab(page, "Projektant");
  const run = page.getByRole("button", { name: "Porównaj warianty" });
  const result = page.getByRole("region", { name: "Ostatnie zakończone porównanie" });
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() !== "GET" && request.url().includes("/api/")) writes.push(request.url());
  });
  const cases = [
    ["Archetypy", "97 → 27", "archetype"],
    ["Obrażenia", "97 → 116", "damage"],
    ["Ochrona", "97 → 121", "protection"],
    ["Cena manewrów", "50 → 52", "maneuvers"],
  ];
  for (const [label, expected, kind] of cases)
  {
    await page.getByRole("button", { name: label, exact: true }).click();
    await run.click();
    await expect(result).toContainText(expected);
    await expect(result).toContainText("Po zamianie miejsc");
    if (kind === "damage") await page.screenshot({ path: testInfo.outputPath("damage.png"), fullPage: true });
    await expectPageFits(page);
    const bar = result.getByRole("button", { name: /^Liczba rund · .*Otwórz powtórkę/ }).first();
    await bar.click();
    await expect(result.getByRole("heading", { name: "Powtórka porównawcza" })).toBeFocused();
    await expect(result.getByText(/^Pierwsza różnica w zdarzeniu/)).toBeVisible();
    await expectPageFits(page);
    if (kind === "maneuvers")
    {
      const price = result.getByRole("region", { name: "Wrażliwość na cenę" });
      await expect(price).toContainText("miejsce A 12 z 128 · miejsce B 12 z 128");
      await expect(price).toContainText("Miejsce B · 60 z 128 wygranych");
      await expect(price).toContainText("Miejsce B · 59 z 128 wygranych");
      await expect(price).toContainText("Ślady użycia i efektu poniżej pochodzą z walk badanej postaci na miejscu A.");
      await result.getByLabel("Próbna cena drugiego manewru").fill("0");
      await expect(result).toContainText("brak ilorazu przy cenie 0");
      await result.getByLabel("Próbna cena drugiego manewru").fill("3");
      await expect(result).toContainText("+10,42 p.p.");
    }
    const note = result.getByLabel("Decyzja projektowa i uzasadnienie");
    await note.fill("Kontrola techniczna · " + label);
    const download = page.waitForEvent("download");
    await result.getByRole("button", { name: "Pobierz porównanie JSON" }).click();
    const saved = testInfo.outputPath(kind + ".json");
    await (await download).saveAs(saved);
    const receipt = JSON.parse(await readFile(saved, "utf8"));
    expect(receipt.comparison.pairs).toHaveLength(128);
    expect(receipt).not.toHaveProperty("evidence");
    expect(receipt.input.change.kind).toBe(kind);
    expect(receipt.note).toContain(label);
    const file = page.getByLabel("Plik porównania");
    await note.fill("");
    await file.setInputFiles(saved);
    await expect(note).toHaveValue(receipt.note);
    await expect(result).toContainText("Odtworzono z pliku");
    if (kind === "maneuvers")
    {
      const trial = result.getByLabel("Próbna cena drugiego manewru");
      await expect(trial).toHaveValue("3");
      const listed = receipt.input.subject.maneuvers.find((m: { id: string }) => m.id === receipt.input.change.secondId).price;
      delete receipt.hypotheticalPrice;
      receipt.note = "Porównanie bez ceny próbnej";
      await file.setInputFiles({ name: "offline.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(receipt)) });
      await expect(note).toHaveValue(receipt.note);
      await expect(trial).toHaveValue(String(listed));
      const save = result.getByRole("button", { name: "Pobierz porównanie JSON" });
      await expect(save).toBeEnabled();
      const offlineDownload = page.waitForEvent("download");
      await save.click();
      const offline = testInfo.outputPath("offline.json");
      await (await offlineDownload).saveAs(offline);
      expect(JSON.parse(await readFile(offline, "utf8"))).toEqual(receipt);
      await trial.fill("");
      await expect(save).toBeDisabled();
      await trial.fill("0");
      await expect(save).toBeEnabled();
      await result.getByText("Które zdolności zadziałały?", { exact: true }).click();
      await result.getByLabel("Ślad w dzienniku").selectOption("effect");
      for (const arm of ["baseline", "variant"])
      {
        await result.getByLabel("Próba dla zdolności").selectOption(arm);
        await result.getByLabel("Nazwa zdolności").fill(arm === "baseline" ? "Pchnięcie" : "rozmachu");
        await expectPageFits(page);
        const sample = result.getByRole("button", { name: /^Potwierdzony efekt · pokaż ziarno/ });
        const seed = (await sample.innerText()).split(" ").at(-1)!;
        await sample.click();
        await expect(result.getByLabel("Ziarno pojedynku")).toHaveValue(seed);
        const frame = result.getByRole("region", { name: "Wybrane zdarzenie zdolności" });
        await expect(frame).toContainText(arm === "baseline" ? "Pchnięcie" : "rozmachu");
        await expect(frame).toContainText("Potwierdzony efekt · zdarzenie");
        await expectPageFits(page);
      }
    }
    if (kind === "damage")
    {
      receipt.comparison.pairs[0].baseline.rounds++;
      await file.setInputFiles({ name: "altered.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(receipt)) });
      await expect(page.getByRole("alert").filter({ hasText: "Niezgodność z zapisem" })).toBeVisible();
      await expect(note).toHaveValue(receipt.note);
    }
  }
  expect(writes).toEqual([]);
  await page.getByRole("button", { name: "Obrażenia", exact: true }).click();
  await page.getByLabel("Zmiana obrażeń").fill("0");
  await run.click();
  await expect(result).toContainText("Pary o różnym przebiegu · 0 / 128");
  await result.getByLabel("Ziarno pojedynku").selectOption("15025");
  await expect(result).toContainText("Przebiegi dla tego ziarna są identyczne.");
  await page.getByLabel("Liczba par").fill("1001");
  await expect(run).toBeDisabled();
  await page.getByLabel("Liczba par").fill("1000");
  await page.getByLabel("Limit rund").fill("100");
  // Deliver the click as soon as the button appears. A fast worker can finish
  // before a second Playwright tap, especially with phone tap delays.
  await run.evaluate(button => new Promise<void>(resolve => {
    const observer = new MutationObserver(() => {
      const stop = Array.from(document.querySelectorAll("button")).find(b => b.textContent === "Przerwij obliczenia");
      if (!stop) return;
      observer.disconnect();
      stop.click();
      resolve();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    (button as HTMLButtonElement).click();
  }));
  await expect(run).toBeEnabled();
  await expect(result).toContainText("Pary o różnym przebiegu · 0 / 128");
});

test("public matchups use the visible cards without a protected batch request", async ({ page }) =>
{
  await mockApplication(page, { admin: false });
  const requests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/characters/by-ids") requests.push(request.method());
  });
  await page.goto("/combat-lab");
  await openTab(page, "Matchupy");
  for (const name of [characterName, "Borowit z Południowej Strażnicy"])
  {
    await page.getByRole("button", { name, exact: true }).click();
    await page.getByRole("button", { name: "Dodaj do macierzy" }).click();
  }
  await page.getByRole("spinbutton").fill("5");
  await page.getByRole("button", { name: "Policz macierz" }).click();
  await expect(page.getByRole("button", { name: /Porównaj w Projektancie · / })).toHaveCount(2);
  expect(requests).toEqual([]);
  await expectPageFits(page);
});

test("W15 opens the frozen ordered matchup and returns to the matrix", async ({ page }) =>
{
  await mockApplication(page);
  const a = { ...fixtureCharacter(), duelMembership: { maneuvers: {
    resolved: 2, duplicates: 0, unresolved: 3, reverseChecked: 2, directWithoutReverse: 1, outsideDirect: 0,
  } } };
  const b = { ...a, duelMembership: undefined, id: opponentId, maneuvers: [], maneuversIds: [], name: "Borowit z Południowej Strażnicy" };
  await page.route("**/characters/by-ids*", route => route.fulfill({ json: [a, b] }));
  await page.goto("/combat-lab");
  await openTab(page, "Matchupy");
  for (const name of [characterName, b.name])
  {
    await page.getByRole("button", { name, exact: true }).click();
    await page.getByRole("button", { name: "Dodaj do macierzy" }).click();
  }
  await page.getByRole("spinbutton").fill("5");
  await page.getByRole("button", { name: "Policz macierz" }).click();
  const cell = page.getByRole("button", { name: /Porównaj w Projektancie · Borowit/ });
  await expect(cell).toBeVisible();
  await page.getByRole("spinbutton").fill("10");
  await cell.click();
  await expect(page.getByLabel("Badana postać")).toHaveValue(opponentId);
  await page.getByText("Sprawdź karty przed porównaniem").click();
  const preflight = page.getByRole("region", { name: "Przed walką · " + characterName });
  await expect(preflight).toContainText("nierozpoznane 3");
  await expect(preflight).toContainText("brak powiązania zwrotnego 1");
  await expect(page.getByRole("region", { name: "Przed walką · " + b.name })).not.toContainText("nierozpoznane 3");
  await expectPageFits(page);
  await expect(page.getByLabel("Liczba par")).toHaveValue("5");
  await expect(page.getByLabel("Pierwsze ziarno")).toHaveValue("0");
  await page.getByRole("button", { name: "Porównaj warianty" }).click();
  await expect(page.getByText("Wyniki porównania")).toBeVisible();
  await expectPageFits(page);
  await page.getByRole("button", { name: "Wróć do zestawienia" }).click();
  await expect(cell).toBeVisible();
  await openTab(page, "Balans");
  for (const name of [characterName, b.name])
  {
    await page.getByRole("button", { name, exact: true }).click();
    await page.getByRole("button", { name: "Dodaj do rosteru" }).click();
  }
  await page.getByRole("button", { name: "Porównaj w Projektancie", exact: true }).click();
  await page.getByRole("button", { name: "Archetypy", exact: true }).click();
  await expect(page.getByRole("button", { name: "Porównaj warianty" })).toBeDisabled();
  await expect(page.getByText("Dodaj do zestawienia dwa archetypy i wspólnego przeciwnika.")).toBeVisible();
  await page.getByRole("button", { name: "Cena manewrów" }).click();
  await expect(page.getByLabel("Manewr bazowy")).toHaveValue("mobile-maneuver-1");
  await page.getByRole("button", { name: "Porównaj warianty" }).click();
  await expect(page.getByRole("region", { name: "Wrażliwość na cenę" })).toContainText("Manewr 2");
  await page.getByLabel("Badana postać").selectOption(opponentId);
  await expect(page.getByText(/Brak dwóch różnych obsługiwanych manewrów/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Porównaj warianty" })).toBeDisabled();
  await expectPageFits(page);
});
