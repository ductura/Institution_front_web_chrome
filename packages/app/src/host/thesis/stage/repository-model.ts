// NF-S-REPOZITORIJ-WEB: the pure rules of "Pripremi za repozitorij". The student chooses open access with a
// licence, or an embargo until a date; the choice is only written into the downloaded metadata, the server
// takes no choice (the package read has no input). Nothing here says who wrote the work (PRODUCT §5).
import type { RepositoryPackage, SecondPackage } from "../../../../../../src/client/repository-package";

export const LICENCES = ["cc-by", "cc-by-sa", "cc-by-nc", "cc-by-nc-sa", "cc-by-nd", "cc-by-nc-nd"] as const;
export type Licence = (typeof LICENCES)[number];
export type Access = "open" | "embargo";

export type Choice = { readonly access: Access; readonly licence: Licence; readonly embargoUntil: string };
export type Checked =
  | { readonly ok: true; readonly choice: Choice }
  | { readonly ok: false; readonly problem: "embargoRequired" | "embargoInvalid" | "embargoPast" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Open access needs no date; an embargo needs a real calendar date after `today` (both "YYYY-MM-DD"). */
export function checkChoice(choice: Choice, today: string): Checked {
  if (choice.access === "open") return { ok: true, choice: { ...choice, embargoUntil: "" } };
  const date = choice.embargoUntil.trim();
  if (date === "") return { ok: false, problem: "embargoRequired" };
  const parsed = DATE.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (parsed === null || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return { ok: false, problem: "embargoInvalid" };
  }
  return date <= today ? { ok: false, problem: "embargoPast" } : { ok: true, choice: { ...choice, embargoUntil: date } };
}

/** The second version of the package carries the saved details, the access among them, so nothing is chosen here. */
export const isSecond = (pkg: RepositoryPackage): pkg is SecondPackage => "details" in pkg;

/** The metadata file: what the server read, and for the first version the student's choice. Only fields of the contract. */
export function metadataFile(pkg: RepositoryPackage, choice: Choice): string {
  return `${JSON.stringify({
    standard: pkg.standard,
    metadata: pkg.metadata,
    ...(isSecond(pkg) ? { details: pkg.details, attachments: pkg.attachments } : {}),
    access: isSecond(pkg) ? pkg.details.access : choice.access === "open" ? { kind: "open", licence: choice.licence } : { kind: "embargo", until: choice.embargoUntil },
    pdf: { filename: pkg.pdf.filename, revision: pkg.pdf.revision, format: pkg.pdf.format, outputSha256: pkg.pdf.outputSha256 },
  }, null, 2)}\n`;
}

/** The names of the gaps the server reports, in the order it gave them, without repeats. */
export function gapsOf(pkg: RepositoryPackage): readonly string[] {
  return [...new Set(pkg.gaps as readonly string[])];
}
