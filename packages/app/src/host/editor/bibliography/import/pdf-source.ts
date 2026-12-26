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
  for (const match of text.matchAll(/\b10\.\d{4,9}\/[-._;()/:a-z0-9]+(?=$|[\s,!?<>"\]#])/gi)) {
    let value = match[0].replace(/[.;:]+$/, "");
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

export async function inspectPdf(file: File, open: (bytes: ArrayBuffer) => Promise<PdfPages>): Promise<PdfChoice[] | "notPdf" | "tooBig"> {
  const accepted = acceptPdf(file);
  if (accepted !== "ok") return accepted;
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return "notPdf" as const;
  const pdf = await open(bytes);
  try {
    const title = await pdf.title?.().catch(() => null);
    const runs = await pdf.text(1).catch(() => []);
    return pdfChoices(title ?? null, pageText(runs));
  } finally {
    await pdf.close();
  }
}
