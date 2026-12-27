import type { CitationNodeV3 } from "@/domain/document";
import { messagesHr } from "@/lib/i18n/messages.hr";

const t = messagesHr.replay;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** A citation by its source's authors and year (only "navod" when the document names no such source) and its locator. */
export function citationLabel(citation: Pick<CitationNodeV3, "sourceId" | "locator">, sources: readonly unknown[]): string {
  const source = sources.find((s) => isObject(s) && s.id === citation.sourceId);
  const authors = isObject(source) && Array.isArray(source.authors)
    ? source.authors.map((a) => (isObject(a) ? str(a.family) || str(a.name) : "")).filter(Boolean).join(", ")
    : "";
  const year = isObject(source) && typeof source.year === "number" ? String(source.year) : "";
  const name = [authors, year].filter(Boolean).join(" ") || t.atomCitationUnknown;
  return citation.locator === undefined || citation.locator === ""
    ? t.atomCitation.replace("{source}", () => name)
    : t.atomCitationAt.replace("{source}", () => name).replace("{locator}", () => citation.locator!);
}
