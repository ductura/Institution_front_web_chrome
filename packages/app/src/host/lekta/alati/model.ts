import {
  bibliographyText, buildStatement, buildTitlePage, countText, ensureTemplatesHeavy, formatCitation, templatesHeavyLoaded, organizeBibliography, selectTemplate, SOURCE_TYPE_FIELDS,
  statementText, templateUnitIds, titlePageText, unitNames,
  type BibResult, type BibSortMode, type CitationInput, type CitationResult, type CitationStyle, type SourceType, type StatementHeading,
  type StatementInput, type StatementModel, type TextMetrics, type TitlePageInput, type TitlePageModel,
} from "../../../../../lekta/ductura/alati.mjs";

export type { BibResult, BibSortMode, StatementHeading, CitationInput, CitationResult, StatementModel, TextMetrics, TitlePageModel };
export { bibliographyText, countText, statementText, titlePageText };

/** The four styles the tool offers (the engine knows more; these are the ones the faculties use). */
export const CITATION_STYLES = ["autor-godina", "fusnota", "ieee", "vancouver"] as const satisfies readonly CitationStyle[];
export type OfferedStyle = (typeof CITATION_STYLES)[number];
export const SOURCE_TYPES = ["knjiga", "poglavlje", "clanak", "mrezni", "zavrsni", "propis"] as const satisfies readonly SourceType[];
export const STATEMENT_KINDS = ["Izjava o izvornosti", "Izjava o akademskoj čestitosti"] as const satisfies readonly StatementHeading[];
export const LEVELS = ["seminar", "final", "graduate", "specialist", "doctoral"] as const;
export type Level = (typeof LEVELS)[number];

export const asStyle = (value: string): OfferedStyle => (CITATION_STYLES as readonly string[]).includes(value) ? (value as OfferedStyle) : "autor-godina";
export const asSourceType = (value: string): SourceType => (SOURCE_TYPES as readonly string[]).includes(value) ? (value as SourceType) : "knjiga";
export const asLevel = (value: string): Level => (LEVELS as readonly string[]).includes(value) ? (value as Level) : "seminar";
export const asSort = (value: string): BibSortMode => value === "appearance" ? "appearance" : "alphabetical";
export const asKind = (value: string): StatementHeading => value === "Izjava o akademskoj čestitosti" ? value : "Izjava o izvornosti";

/** The fields of the form for one kind of source, in the order Lekta keeps them. */
export function fieldsFor(type: SourceType): readonly (keyof CitationInput)[] {
  return SOURCE_TYPE_FIELDS[type].map((f) => f.key);
}

/** A citation is composed once there is a title, and an author unless the source has none by nature (a regulation, a web page). */
export function composeCitation(given: CitationInput, style: OfferedStyle): CitationResult | null {
  // Only the fields of the chosen source type count: a value typed for another type (hidden since the type changed) must not leak into the citation.
  const shown = new Set<string>(fieldsFor(given.type));
  const input = Object.fromEntries(Object.entries(given).filter(([key]) => key === "type" || shown.has(key))) as CitationInput;
  const filled = (v: string | undefined) => (v ?? "").trim() !== "";
  const authorless = input.type === "propis" || input.type === "mrezni";
  if (!filled(input.title) || (!authorless && !filled(input.authors))) return null;
  return formatCitation(input, style);
}

/** What `sources.lookup.post` answers for a DOI (a record or nothing); the names are the server's. */
export type LookedUp = {
  readonly type: "book" | "chapter" | "article" | null;
  readonly title: string;
  readonly authors: readonly { readonly name: string; readonly family?: string; readonly given?: string }[];
  readonly year?: number;
  readonly journal?: string;
  readonly bookTitle?: string;
  readonly publisher?: string;
  readonly place?: string;
  readonly volume?: string;
  readonly issue?: string;
  readonly pages?: string;
};

/** The server's record as the tool's form: the DOI is kept as typed, a field the catalogue lacks stays empty. */
export function inputFromLookup(source: LookedUp, doi: string): CitationInput {
  const authors = source.authors
    .map((a) => (a.family !== undefined ? `${a.family}, ${a.given ?? ""}`.replace(/,\s*$/, "") : a.name.trim()))
    .filter((a) => a !== "")
    .join("; ");
  const type: SourceType = source.type === "article" ? "clanak" : source.type === "chapter" ? "poglavlje" : "knjiga";
  const out: CitationInput = { type, authors, title: source.title, doi };
  if (source.year !== undefined) out.year = String(source.year);
  if (source.publisher) out.publisher = source.publisher;
  if (source.place) out.place = source.place;
  if (source.volume) out.volume = source.volume;
  if (source.issue) out.issue = source.issue;
  if (source.pages) out.pages = source.pages;
  const container = type === "clanak" ? source.journal : source.bookTitle;
  if (container) out.container = container;
  return out;
}

/** A DOI as typed or pasted (with or without its URL), or null when it is not one. */
export function parseDoi(text: string): string | null {
  const doi = text.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");
  return /^10\.\d{4,9}\/[\x21-\x7e]+$/.test(doi) && doi.length <= 200 ? doi : null;
}

/** Bibliography tidy-up; an empty or blank input has nothing to tidy. */
export function tidyBibliography(raw: string, sort: BibSortMode): BibResult | null {
  return raw.trim() === "" ? null : organizeBibliography(raw, { sort });
}

export type UnitOption = { readonly id: string; readonly name: string };

/** The faculties Lekta has a title-page template for, by name (the doctoral template of a faculty is the faculty's). */
export function templateUnits(): UnitOption[] {
  const names = unitNames();
  const ids = [...new Set(templateUnitIds().map((id) => id.replace(/-(doctoral|specialist)$/, "")))];
  return ids.map((id) => ({ id, name: names[id] ?? id })).sort((a, b) => a.name.localeCompare(b.name, "hr"));
}

export type TitlePageResult = { model: TitlePageModel; text: string; provenance: "official" | "derived" | "generic"; templateName: string | null; reused: boolean };

/** The layouts of the templates load apart from their index; false when they could not be loaded (the tool says so). */
export async function loadTemplates(): Promise<boolean> {
  try {
    await ensureTemplatesHeavy();
    return templatesHeavyLoaded();
  } catch {
    return false;
  }
}

/** The title page for a faculty's template (or the general layout) and a kind of work; null until there is a title. */
export function composeTitlePage(input: TitlePageInput, unitId: string, level: Level): TitlePageResult | null {
  if ((input.title ?? "").trim() === "") return null;
  // Without the loaded layouts a faculty's template cannot be told from the general one, so only the general layout is used.
  const selection = unitId !== "" && templatesHeavyLoaded() ? selectTemplate(unitId, level) : selectTemplate(null, level);
  const model = buildTitlePage(input, selection.template ?? undefined);
  return {
    model, text: titlePageText(model), provenance: selection.provenance,
    templateName: selection.template?.name ?? null, reused: selection.levelReused === true,
  };
}

/** The statement; null until there is a name, since a statement without one signs nothing. */
export function composeStatement(input: StatementInput): { model: StatementModel; text: string } | null {
  if ((input.author ?? "").trim() === "") return null;
  const model = buildStatement(input);
  return { model, text: statementText(model) };
}

export { templatesHeavyLoaded };
export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
