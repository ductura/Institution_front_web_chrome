// ED-POB-34: the answer of the server's own example (review-cited-zotero-and-mendeley) and the same file as plain text.
import type { DocxReview, ImportBlock } from "@/client/import";
import vectors from "@/client/migration-contract-vectors.generated.json";

export const CITED_BODY = vectors.find((vector) => vector.name === "review-cited-zotero-and-mendeley")!.response.body as unknown as DocxReview & Record<string, unknown>;
export const [BOOK, ARTICLE] = CITED_BODY.content.sources as unknown as [{ id: string; title: string }, { id: string; title: string; doi: string }];
export const SHOWN = "Šume su stare (Šumić 2019, 12), a rijeke još starije (Rijekić 2021).";
export const block = (text: string, type: "paragraph" | "quote" | "bulletItem" = "paragraph"): ImportBlock => ({ type, children: [{ type: "text", text, marks: [] }] }) as ImportBlock;
