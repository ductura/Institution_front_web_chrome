import { isAllowedText } from "@/domain/document/forbidden";
import { parseIdentifier } from "@/components/editor/sources/quick-source/identifier";
import { SEARCH_MAX, SEARCH_MIN } from "@/components/editor/sources/quick-source/lookup";
import type { PdfPages } from "@/components/editor/sources/proofs/pdf-pages";
import { acceptPdf } from "../../pdf-reader/reader-model";
import { pageText } from "../../source-search/search-model";

export type PdfChoice = { kind: "title" | "doi"; value: string };

function usableTitle(raw: string | null) {
  const title = raw?.replace(/\s+/gu, " ").trim();
  if (!title || title.length < SEARCH_MIN || title.length > SEARCH_MAX || !isAllowedText(title, SEARCH_MAX)) return null;
  if (!/\p{L}/u.test(title) || /^(?:untitled|bez naslova)$|[\\@]|(?:^|\s)\/|:\/\/|\.(?:docx?|pdf|odt)$/iu.test(title)) return null;
  return title;
}

export function pdfChoices(rawTitle: string | null, text: string): PdfChoice[] {
  const choices: PdfChoice[] = [];
  const title = usableTitle(rawTitle);
  if (title) choices.push({ kind: "title", value: title });
  const seen = new Set<string>();
  // Legacy article identifiers contain both semicolons and a numeric field
  // in angle brackets. Never return the prefix of a broken field or a tag.
  const wrapped = /<(?:https?:\/\/(?:dx\.)?doi\.org\/)?$/i;
  const doi = /\b10\.\d{4,9}\/(?:[-._()/:a-z0-9<>]|;(?!10\.\d{4,9}\/)){1,200}(?=;10\.\d{4,9}\/|$|[\s,!?"„“”«»\]#])/gi;
  for (const match of text.matchAll(doi)) {
    let value = match[0].replace(/[.;:]+$/, "");
    if (value.endsWith(">")) {
      const prefix = text.slice(Math.max(0, match.index - "<https://dx.doi.org/".length), match.index);
      if (wrapped.test(prefix)) value = value.slice(0, -1);
    }
    if (/[<>]/.test(value.replace(/<\d[-._;()/:a-z0-9]*>/gi, ""))) continue;
    const opens = value.split("(").length;
    if (value.endsWith(")") && opens < value.split(")").length) value = value.slice(0, -1);
    if (opens !== value.split(")").length) continue;
    const id = parseIdentifier(value);
    if (id?.kind !== "doi" || seen.has(id.value.toLowerCase())) continue;
    seen.add(id.value.toLowerCase());
    choices.push({ kind: "doi", value: id.value });
    if (seen.size === 5) break;
  }
  return choices;
}

export async function inspectPdf(file: File, open: (bytes: ArrayBuffer) => Promise<PdfPages>, signal?: AbortSignal): Promise<PdfChoice[] | "notPdf" | "tooBig"> {
  const accepted = acceptPdf(file);
  if (accepted !== "ok") return accepted;
  const bytes = await file.arrayBuffer();
  signal?.throwIfAborted();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return "notPdf" as const;
  const pdf = await open(bytes);
  // Release the reader even if metadata or page extraction is still pending.
  let closing: Promise<void> | undefined;
  const close = () => closing ??= Promise.resolve(pdf.close());
  const cancel = () => { void close().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    signal?.throwIfAborted();
    const title = await pdf.title?.().catch(() => null);
    signal?.throwIfAborted();
    const runs = await pdf.text(1).catch(() => []);
    signal?.throwIfAborted();
    return pdfChoices(title ?? null, pageText(runs));
  } finally {
    signal?.removeEventListener("abort", cancel);
    await close();
  }
}
