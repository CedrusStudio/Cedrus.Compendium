import assert from "node:assert/strict";
import { test } from "node:test";
import { handleDamageOffenseRolls, handleWeaponDamageRolls } from "@/domain/characters/combat/Offense";
import { configurationFor } from "./design";

test("the two short probes exchange raw damage ranges with one flat weapon bonus", () =>
{
  const weakFirst = configurationFor("weak-then-strong", "balanced", "A", "opponent-first").b;
  const strongFirst = configurationFor("strong-then-weak", "balanced", "A", "opponent-first").b;

  function ranges(snapshot: typeof weakFirst)
  {
    const opening = snapshot.maneuvers[0]?.effects[0];
    const weapon = snapshot.offenses[0];
    assert.ok(opening?.type === "damage" && weapon);
    return [0, 0.999].map(sample =>
    {
      const random = () => sample;
      return {
        opening: handleDamageOffenseRolls({ ...opening.damage, isPhantom: false }, random).total,
        weapon: handleWeaponDamageRolls(weapon.leadingWeapon, random).total +
          handleDamageOffenseRolls(weapon.damageBonus, random).total,
      };
    });
  }

  assert.deepEqual(ranges(weakFirst), [
    { opening: 2, weapon: 14 },
    { opening: 5, weapon: 24 },
  ]);
  assert.deepEqual(ranges(strongFirst), [
    { opening: 14, weapon: 2 },
    { opening: 24, weapon: 5 },
  ]);
});
