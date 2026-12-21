import { createHash } from "node:crypto";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { complexReviewAreas, complexReviewStatuses } from "@/domain/data-quality/warriorComplexReview";
import { buildReview } from "./build";
import { renderReview } from "./render";
import { readSource } from "./source";
import type { ReviewRow } from "./types";

function spreadsheetCell(text: string | number)
{
  const raw = String(text);
  // CSV is for inspection only. The JSON preserves exact source values.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function csv(rows: ReviewRow[]): string
{
  const header = ["Typ", "ID", "Nazwa", "Ranga", "Zakres", "Karty", "Wojownicy", "Stan efektów", "Oryginał",
    "Propozycja", "Redakcja", "Pytania", "Kontrola efektów", "Porównanie rang", "Podstawa zakresu", "Metadane", "Efekty", "Źródło", "Etap naliczania atutu", "Uwagi o atucie",
    "Obszar złożonej reguły", "Ocena obsługi", "Uzasadnienie", "Wpływ na ocenę"];
  const values = rows.map(r => [r.kind, r.id, r.name, r.grade, r.scope, r.users, r.warriors, r.mapping, r.description,
    r.proposal, ...[r.changes, r.questions, r.effectNotes, r.familyNotes, r.scopeReasons, r.metadata].map(items => items.join(" | ")),
    r.effectsJson, r.source, r.perkAudit?.stage ?? "", r.perkAudit?.note ?? "",
    r.complexRules.map(rule => complexReviewAreas[rule.area]).join(" | "),
    r.complexRules.map(rule => complexReviewStatuses[rule.status]).join(" | "),
    r.complexRules.map(rule => rule.reason).join(" | "), r.complexRules.map(rule => rule.impact).join(" | ")]);
  return "\ufeff" + [header, ...values].map(line => line.map(spreadsheetCell).join(";")).join("\r\n") + "\r\n";
}

export function exportReview(directory: string, revision: string, destination: string)
{
  const source = readSource(directory);
  const report = buildReview(source, revision);
  const output = resolve(destination);
  const physical = join(realpathSync(dirname(output)), basename(output));
  const path = relative(realpathSync(directory), physical);
  if (path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path))
    throw new Error("Review output cannot be inside the export");

  const files = {
    "review.json": JSON.stringify(report, null, 2) + "\n",
    "index.html": renderReview(report),
    "review.csv": csv(report.rows),
  };
  mkdirSync(output, { mode: 0o700 });
  const sha256: Record<string, string> = {};
  for (const [file, text] of Object.entries(files))
  {
    writeFileSync(join(output, file), text, { flag: "wx", mode: 0o600 });
    sha256[file] = createHash("sha256").update(text).digest("hex");
  }
  const receipt = {
    schemaVersion: 1, status: "draft", sourceRevision: revision, createdAt: source.createdAt,
    inputSha256: source.hashes, outputSha256: sha256,
    rows: report.rows.length, changed: report.rows.filter(row => row.proposal !== row.description).length,
    characters: report.characters, warriors: report.warriors, databaseWrites: 0,
  };
  writeFileSync(join(output, "receipt.json"), JSON.stringify(receipt, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return receipt;
}
