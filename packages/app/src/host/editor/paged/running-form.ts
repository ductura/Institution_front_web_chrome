// ED-POB-123: the fields of "Postavke odjeljka" and `heading.section`, both ways. Pure, so the dialog only draws them.
import { validateSection, type DocumentSection, type RunningLine, type RunningPages, type RunningPart } from "../../../../../editor-core/src/document/document/section-v5";
import type { ValidationError } from "../../../../../editor-core/src/document/document/validate";

export const PLACES = ["left", "center", "right"] as const;
export const VARIANTS = ["default", "first", "even"] as const;
export type Variant = (typeof VARIANTS)[number];
export type PlaceChoice = "" | "chapter" | "page" | "pageOf" | "text" | "kept";
export type Place = { readonly choice: PlaceChoice; readonly text: string; readonly kept?: readonly RunningPart[] };
export type Line = readonly [Place, Place, Place];
/** One of the head or the foot. `own` off: the section says nothing and the one before goes on. */
export type Running = { readonly own: boolean; readonly first: boolean; readonly even: boolean; readonly lines: Readonly<Record<Variant, Line>> };
export type NumberingChoice = "" | NonNullable<DocumentSection["pageNumbering"]>["format"];
export type OrientationChoice = "" | NonNullable<DocumentSection["orientation"]>;
export type Form = {
  readonly headers: Running; readonly footers: Running; readonly gutter: string;
  /** "" goes on from the section before; `start` empty goes on counting. */
  readonly numbering: NumberingChoice; readonly start: string; readonly orientation: OrientationChoice;
};

const PAGE_OF: readonly RunningPart[] = [{ type: "text", text: "Stranica " }, { type: "pageNumber" }, { type: "text", text: " od " }, { type: "pageCount" }];
const EMPTY: Place = { choice: "", text: "" };
const EMPTY_LINE: Line = [EMPTY, EMPTY, EMPTY];
const TWIPS_PER_CM = 567;

function placeOf(parts: readonly RunningPart[] | undefined): Place {
  if (!parts) return EMPTY;
  const [only] = parts;
  if (parts.length === 1 && only) {
    if (only.type === "chapter") return { choice: "chapter", text: "" };
    if (only.type === "pageNumber") return { choice: "page", text: "" };
    if (only.type === "text") return { choice: "text", text: only.text };
  }
  if (JSON.stringify(parts) === JSON.stringify(PAGE_OF)) return { choice: "pageOf", text: "" };
  return { choice: "kept", text: "", kept: parts };
}

const lineOf = (line: RunningLine | undefined): Line => [placeOf(line?.left), placeOf(line?.center), placeOf(line?.right)];

function runningOf(pages: RunningPages | undefined): Running {
  return {
    own: !!pages, first: !!pages?.first, even: !!pages?.even,
    lines: { default: lineOf(pages?.default), first: lineOf(pages?.first), even: lineOf(pages?.even) },
  };
}

export function formOf(section: DocumentSection | null): Form {
  return {
    headers: runningOf(section?.headers), footers: runningOf(section?.footers),
    numbering: section?.pageNumbering?.format ?? "", orientation: section?.orientation ?? "",
    start: section?.pageNumbering?.start === undefined ? "" : String(section.pageNumbering.start),
    gutter: section?.gutter === undefined ? "" : String(Math.round((section.gutter / TWIPS_PER_CM) * 100) / 100).replace(".", ","),
  };
}

function partsOf(place: Place): readonly RunningPart[] | undefined {
  switch (place.choice) {
    case "chapter": return [{ type: "chapter" }];
    case "page": return [{ type: "pageNumber" }];
    case "pageOf": return PAGE_OF;
    case "text": return place.text.trim() ? [{ type: "text", text: place.text }] : undefined;
    case "kept": return place.kept;
    default: return undefined;
  }
}

function pagesOf(running: Running): RunningPages | undefined {
  if (!running.own) return undefined;
  const line = (places: Line): RunningLine => Object.fromEntries(PLACES.flatMap((name, i) => {
    const parts = partsOf(places[i]!);
    return parts ? [[name, parts]] : [];
  }));
  const shown = VARIANTS.filter((variant) => variant === "default" || running[variant]);
  return Object.fromEntries(shown.map((variant) => [variant, line(running.lines[variant])]));
}

export function setPlace(running: Running, variant: Variant, index: number, change: Partial<Place>): Running {
  const line = running.lines[variant].map((place, i) => (i === index ? { ...place, ...change } : place)) as unknown as Line;
  return { ...running, lines: { ...running.lines, [variant]: line } };
}

export const EMPTY_RUNNING: Running = { own: false, first: false, even: false, lines: { default: EMPTY_LINE, first: EMPTY_LINE, even: EMPTY_LINE } };

/**
 * The section the heading keeps after the form. `null`: no section. A first number without a chosen style counts
 * in figures. `undefined`: a value the contract refuses (binding edge, first number, or a text over 200 characters).
 */
export function sectionFrom(was: DocumentSection | null, form: Form): DocumentSection | null | undefined {
  const typed = form.gutter.trim().replace(",", ".");
  const gutter = typed ? Math.round(Number(typed) * TWIPS_PER_CM) : undefined;
  const start = form.start.trim() ? Number(form.start.trim()) : undefined;
  const pageNumbering = form.numbering || start !== undefined
    ? { format: form.numbering || "decimal", ...(start !== undefined && { start }) } : undefined;
  const section = Object.fromEntries(Object.entries({
    ...was, headers: pagesOf(form.headers), footers: pagesOf(form.footers), gutter, pageNumbering,
    orientation: form.orientation || undefined,
  }).filter(([, value]) => value !== undefined)) as DocumentSection;
  if (!Object.keys(section).length) return null;
  const errors: ValidationError[] = [];
  validateSection(section, "section", errors);
  return errors.length ? undefined : section;
}
