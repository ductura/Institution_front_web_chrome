import { documentSources, type ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { sourcesMentionHr as t } from "./messages.hr";

type Doc = Parameters<typeof documentSources>[0];

/** Where the work appeared, from its own fields; empty when the record says nothing. */
function detail(source: Record<string, unknown> | undefined): string {
  const text = (key: string) => (typeof source?.[key] === "string" ? (source[key] as string).trim() : "");
  const venue = text("journal") || text("bookTitle") || text("publisher") || text("url");
  return [venue, text("pages") && t.pages(text("pages"))].filter(Boolean).join(", ");
}

const repeated = (labels: readonly string[]) => new Set(labels.filter((label, i) => labels.indexOf(label) !== i));

/**
 * `documentSources`, with two works of one author and year told apart in lists. A row that shows the title beside the
 * label (`titled`) needs more only where the titles are equal too; a row of the label alone takes the title first.
 * Otherwise the journal, book or publisher and pages, and their order where the records say the same. This names a
 * row; it is not a citation style.
 */
export function distinctSources(doc: Doc, titled = false): ProofSource[] {
  const options = documentSources(doc);
  if (!repeated(options.map((o) => o.label)).size) return options;
  const list = doc?.attrs?.sources as readonly Record<string, unknown>[];
  const rows = options.map((o) => {
    const source = list.find((s) => s?.id === o.id);
    const title = typeof source?.title === "string" ? source.title.trim() : "";
    return { ...o, source, title, key: titled ? JSON.stringify([o.label, title]) : o.label };
  });
  const same = repeated(rows.map((r) => r.key));
  const named = rows.map((r) => {
    if (!same.has(r.key)) return r;
    const byTitle = !titled && r.title !== r.label && rows.some((other) => other.key === r.key && other.title !== r.title);
    const more = byTitle ? r.title : detail(r.source);
    return more ? { ...r, label: `${r.label}, ${more}`, key: JSON.stringify([more, r.key]) } : r;
  });
  const still = repeated(named.map((r) => r.key));
  const seen = new Map<string, number>();
  return named.map(({ id, label, key }) => {
    if (!still.has(key)) return { id, label };
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return { id, label: t.record(label, n) };
  });
}
