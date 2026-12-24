import { beforeAll, expect, it } from "vitest";
import { findCatalogDescriptionWarnings } from "@/domain/characters/catalogDescriptionMetadata";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { priorityRanks, profileRanks } from "@/domain/combat-lab/engine/profileRanks";
import {
  w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews,
} from "@/domain/combat-lab/engine/warriorManeuvers";
import {
  revisedWarriorManeuverDescription, shortOncePerFightDescription,
} from "@/domain/combat-lab/engine/warriorManeuverDescriptions";
import { reviewDescriptions, type CatalogData } from "../../../scripts/catalog-review/guardedPlan";

beforeAll(() => loadPlugins());

const ranks = [...profileRanks, ...priorityRanks, ...w9WarriorManeuverReviews,
  ...w10WarriorManeuverReviews, ...w12WarriorManeuverReviews]
  .filter(rank => shortOncePerFightDescription(rank.rule, rank.grade));

it.each(ranks)("audits and replaces the exact previous text of $name $grade", rank => {
  const prior = revisedWarriorManeuverDescription(rank.rule, rank.grade) ?? rank.proposal;
  const make = (description: string, cooldown = rank.cooldown): CatalogData => new Map([["Maneuver", [{
    id: "synthetic", name: rank.name, grade: rank.grade, description, cooldown,
    price: 6, tags: rank.tags ?? [], castTime: rank.castTime,
    structuredRequirements: rank.structuredRequirements ?? null,
    replaces: [], characterIds: [], effects: null, simulatable: null, unsupportedReason: null,
  }]]]);
  const original = make(rank.original);
  const [change] = reviewDescriptions(original, make(prior), [rank]);
  expect(findCatalogDescriptionWarnings({ ...rank, description: prior })).toContain("cooldown-repeat");
  expect(findCatalogDescriptionWarnings({ ...rank, description: change!.proposedDescription })).toEqual([]);
  expect(change!.qualifiedHash).not.toBe(change!.proposedHash);
  expect(() => reviewDescriptions(original, make(prior, 1), [rank])).toThrow();
  expect(() => reviewDescriptions(original, make(prior + " Tylko raz."), [rank])).toThrow();
});
