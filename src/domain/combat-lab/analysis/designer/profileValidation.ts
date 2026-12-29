import type { DesignerInput } from "./study";
import { studySnapshotSchema } from "./studySnapshotSchema";

const names = new Map([
  ["offenses", "atak"], ["defenses", "obrona"], ["spells", "zaklęcie"],
  ["maneuvers", "manewr"], ["buffProfiles", "profil premii"],
  ["leadingWeapon", "broń główna"], ["secondaryWeapon", "druga broń"],
  ["damageBonus", "obrażenia"], ["additionalDamageBonus", "dodatkowe obrażenia"],
  ["protection", "ochrona pancerza"], ["bonus", "premia"],
  ["grade", "ranga"], ["amount", "liczba kości"],
]);

function location(role: string, path: readonly PropertyKey[])
{
  return role + path.map(key => typeof key === "number" ? " " + (key + 1)
    : " · " + (names.get(String(key)) ?? String(key))).join("");
}

function checkLimits(value: unknown, role: string, path: (string | number)[]): void
{
  if ((Array.isArray(value) && value.length > 2000) || path.length > 48 ||
    (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > 1e6)))
    throw new Error("Dane profilu przekraczają limity odtwarzania. " + location(role, path) + ".");
  if (!value || typeof value !== "object") return;
  for (const [key, field] of Object.entries(value))
  {
    if (key === "__proto__" || key === "constructor" || key === "prototype")
      throw new Error("Nieobsługiwane dane profilu. " + location(role, path) + ".");
    path.push(Array.isArray(value) ? Number(key) : key);
    if ((key === "amount" || key === "grade") && typeof field === "number" && Math.abs(field) > 100)
      throw new Error("Nieobsługiwane dane profilu. " + location(role, path) + " ma wartość " + field +
        ". Limit bezwzględny wynosi 100. Sprawdź profil i premie tymczasowe.");
    checkLimits(field, role, path);
    path.pop();
  }
}

/** Only a numerical change can push a validated input beyond the study limits. */
export function checkAdjustedProfile(profile: DesignerInput["subject"])
{
  checkLimits(profile, "Wariant po zmianie", []);
}

/** Validate the actual frozen inputs without coercing or replacing any historical values. */
export function checkProfiles(input: DesignerInput, requireRollableDice = false)
{
  function check(snapshot: unknown, role: string)
  {
    checkLimits(snapshot, role, []);
    const result = studySnapshotSchema.safeParse(snapshot);
    if (!result.success)
      throw new Error("Niepełny profil uczestnika. " + location(role, result.error.issues[0]?.path ?? []) + ".");
    // A positive count at rank zero must not absorb Immunity or grant Weak Point dice.
    if (!requireRollableDice) return;
    for (const [index, offense] of result.data.offenses.entries())
    {
      for (const key of ["leadingWeapon", "secondaryWeapon", "damageBonus", "additionalDamageBonus"] as const)
      {
        const pool = offense[key];
        if (pool && pool.amount > 0 && pool.grade === 0)
          throw new Error(location(role, ["offenses", index, key]) + ". Wybierz co najmniej k2 albo ustaw liczbę kości na 0.");
      }
    }
  }
  check(input.subject, "Postać A");
  check(input.opponent, "Przeciwnik B");
  if (input.change.kind === "archetype") check(input.change.replacement, "Drugi archetyp");
}
