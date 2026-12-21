import type { ComplexRuleReview } from "../../src/domain/data-quality/warriorComplexReview";
import type { auditPerkMechanics } from "../../src/domain/data-quality/warriorPerkAudit";

export const catalogKinds = ["Maneuver", "Stance", "State", "Perk"] as const;
export type CatalogKind = typeof catalogKinds[number];
export type Scope = "warrior" | "shared" | "linked" | "related" | "candidate" | "other";
export type Mapping = "present" | "incomplete" | "unsupported" | "missing" | "invalid" | "not-modeled";
export type ReviewRow = {
  kind: CatalogKind;
  id: string;
  name: string;
  grade: number;
  description: string;
  proposal: string;
  changes: string[];
  questions: string[];
  effectNotes: string[];
  familyNotes: string[];
  scope: Scope;
  scopeReasons: string[];
  users: number;
  warriors: number;
  mapping: Mapping;
  complexRules: ComplexRuleReview[];
  perkAudit?: ReturnType<typeof auditPerkMechanics>;
  effectsJson: string;
  metadata: string[];
  source: string;
};
export type CatalogReview = {
  schemaVersion: 1;
  sourceRevision: string;
  createdAt: string;
  manifestSha256: string;
  characters: number;
  warriors: number;
  warnings: string[];
  rows: ReviewRow[];
};
