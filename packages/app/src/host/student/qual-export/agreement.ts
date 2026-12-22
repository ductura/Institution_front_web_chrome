/**
 * STE-KOD-2: how much two members of a team agree in coding the same material, in percent, worked out in this browser
 * from two files of `qualitative-export-v1` (the student's own and the one a colleague gave them). Nothing is sent and
 * nothing is kept; the server knows no team, so it is never asked. The look is Design Studio's.
 *
 * Each member uploaded the material themselves, so its id differs between the files: the student says which material
 * of the other file is the same text. Codes are paired by name (the same name, letter case aside); a code only one of
 * them has still counts, as a disagreement. The unit is a paragraph with a code: both marked it, or only one did.
 * Percent agreement is the share of units both marked among the units either marked; it describes the two codings,
 * it never ranks the people.
 */
import migrationContracts from "@/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "@/client/schema-check";

import type { QualExport } from "./model";

const EXPORT = migrationContracts["student.qual-export.get"].responses["200"].content["application/json"].schema as Schema;
/** A file bigger than this is not read: far beyond a student's coding of one project. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export type ReadFile = { ok: true; data: QualExport } | { ok: false; reason: "tooBig" | "notJson" | "notExport" };

/** Reads the colleague's file; anything that is not the export the server gives is refused, never half read. */
export function readExportFile(text: string): ReadFile {
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES) return { ok: false, reason: "tooBig" };
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false, reason: "notJson" }; }
  return matchesSchema(EXPORT, value) ? { ok: true, data: value as QualExport } : { ok: false, reason: "notExport" };
}

/** The materials of a file, in the order they first appear, with how many passages each has. */
export function materialsOf(data: QualExport): { material: string; segments: number }[] {
  const n = new Map<string, number>();
  for (const s of data.segments) n.set(s.material, (n.get(s.material) ?? 0) + 1);
  return [...n].map(([material, segments]) => ({ material, segments }));
}

const key = (name: string) => name.normalize("NFC").trim().toLocaleLowerCase("hr");

/** The units of one member in one material: "paragraph|code name" for every paragraph with that code. */
function unitsOf(data: QualExport, material: string): Map<string, string> {
  const names = new Map(data.codebook.map((c) => [c.code, c.name]));
  const units = new Map<string, string>();
  for (const s of data.segments) {
    if (s.material !== material) continue;
    const name = names.get(s.code);
    if (name === undefined) continue;
    units.set(`${s.paragraph}|${key(name)}`, name);
  }
  return units;
}

export type CodeAgreement = { name: string; both: number; onlyMine: number; onlyTheirs: number; percent: number | null };
export type Agreement = { both: number; onlyMine: number; onlyTheirs: number; percent: number | null; codes: CodeAgreement[] };

const percentOf = (both: number, all: number): number | null => (all === 0 ? null : Math.round((both / all) * 1000) / 10);

/**
 * Agreement between my coding of `mine.material` and the colleague's coding of `theirs.material`. With no unit on
 * either side the percent is null (nothing to compare), never 0 or 100. Codes come in the order of my codebook,
 * then the colleague's codes I do not have.
 */
export function agreement(mine: { data: QualExport; material: string }, theirs: { data: QualExport; material: string }): Agreement {
  const a = unitsOf(mine.data, mine.material);
  const b = unitsOf(theirs.data, theirs.material);
  const order = [...mine.data.codebook, ...theirs.data.codebook].map((c) => c.name);
  const codes = new Map<string, CodeAgreement>();
  for (const name of order) {
    if (!codes.has(key(name))) codes.set(key(name), { name, both: 0, onlyMine: 0, onlyTheirs: 0, percent: null });
  }
  for (const unit of new Set([...a.keys(), ...b.keys()])) {
    const code = codes.get(unit.slice(unit.indexOf("|") + 1))!;
    if (a.has(unit) && b.has(unit)) code.both += 1;
    else if (a.has(unit)) code.onlyMine += 1;
    else code.onlyTheirs += 1;
  }
  const list = [...codes.values()]
    .filter((c) => c.both + c.onlyMine + c.onlyTheirs > 0)
    .map((c) => ({ ...c, percent: percentOf(c.both, c.both + c.onlyMine + c.onlyTheirs) }));
  const both = list.reduce((n, c) => n + c.both, 0);
  const onlyMine = list.reduce((n, c) => n + c.onlyMine, 0);
  const onlyTheirs = list.reduce((n, c) => n + c.onlyTheirs, 0);
  return { both, onlyMine, onlyTheirs, percent: percentOf(both, both + onlyMine + onlyTheirs), codes: list };
}
