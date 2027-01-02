// LIT-PROVJERA-POSTOJANJA-LOGIKA: the query for citations.verify-existence.get built from one source of the work's
// literature (the document's `sources`, the same records for the student's panel and the teacher's overview). Only
// the DOI, title, authors, year and journal or book of the source leave the browser, never the text of the work (D-232).
// With a DOI the server looks the DOI up (found or not found), without one it matches by title.

/** The query of one source; every field within the limits of the route. */
export type ExistenceQuery = { readonly title: string; readonly authors?: string; readonly year?: string; readonly container?: string; readonly doi?: string };

const TITLE_MAX = 1000;
const AUTHORS_MAX = 1000;
const CONTAINER_MAX = 500;
const DOI_MAX = 300;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const line = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

function authorName(author: unknown): string {
  if (!isObj(author)) return "";
  if (author.kind === "organization") return line(author.name);
  const family = line(author.family);
  const given = line(author.given);
  return family && given ? `${family}, ${given}` : family;
}

/** The bare DOI of a source, or "" when the field holds none; a value that is no DOI is not sent (the route refuses it). */
function doiOf(value: unknown): string {
  const doi = line(value).replace(/^https?:\/\/(?:dx\.)?doi\.org\//iu, "").replace(/^doi:\s*/iu, "").replace(/[.,;]+$/u, "");
  return doi.length <= DOI_MAX && /^10\.\d{4,9}\/\S+$/u.test(doi) ? doi : "";
}

/** "Prezime, Ime; Prezime, Ime" (Lekta's parseAuthors form); whole names only, as many as fit the limit. */
function authorsOf(list: unknown): string {
  let out = "";
  for (const name of (Array.isArray(list) ? list : []).map(authorName).filter(Boolean)) {
    const next = out ? `${out}; ${name}` : name;
    if (next.length > AUTHORS_MAX) break;
    out = next;
  }
  return out;
}

/**
 * The query for one source, or null when there is nothing to ask: a web page (Crossref indexes no web pages) or a
 * source without a title. A title or container over the limit is cut, never refused.
 */
export function existenceQuery(source: Obj): ExistenceQuery | null {
  if (source.type === "web") return null;
  const title = line(source.title).slice(0, TITLE_MAX).trim();
  if (!title) return null;
  const authors = authorsOf(source.authors);
  const year = typeof source.year === "number" && Number.isInteger(source.year) && source.year >= 1000 && source.year <= 9999 ? String(source.year) : "";
  const container = line(source.type === "article" ? source.journal : source.type === "chapter" ? source.bookTitle : "").slice(0, CONTAINER_MAX).trim();
  const doi = doiOf(source.doi);
  return { title, ...(doi ? { doi } : {}), ...(authors ? { authors } : {}), ...(year ? { year } : {}), ...(container ? { container } : {}) };
}

/** One key per distinct query, so two sources that ask the same thing are asked once. */
export function queryKey(query: ExistenceQuery): string {
  return JSON.stringify([query.title, query.authors ?? "", query.year ?? "", query.container ?? "", query.doi ?? ""]);
}
