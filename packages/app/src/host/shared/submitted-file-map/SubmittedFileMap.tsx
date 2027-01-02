"use client";

import { useRef, useState } from "react";
import { TextField } from "@ductura/ui";

import { findSubmittedFile, type SubmittedFile } from "../../../../../../src/client/submitted-file";
import type { PdfPages } from "../../../../../../src/components/editor/sources/proofs/pdf-pages";
import { PdfPagePreview } from "../../editor/export/PdfPagePreview";
import { openingOf } from "../paragraph-origin/model";
import { paragraphOriginMessages } from "../paragraph-origin/messages.hr";
import { textBlocksOfDocument } from "../provenance/marked-text";
import { pinReplay } from "../replay-entry/entry";
import { mapFile, passagesOn, type FileMap } from "./model";
import { submittedFileText as t } from "./messages.hr";
import styles from "./SubmittedFileMap.module.css";

const MAX_BYTES = 50 * 1024 * 1024;

export type FileMapDeps = {
  readonly find?: (documentId: string, bytes: Uint8Array<ArrayBuffer>) => Promise<SubmittedFile>;
  readonly open?: (bytes: ArrayBuffer) => Promise<Pick<PdfPages, "count" | "text" | "close">>;
};

type Refused = "otherFile" | "signedOut" | "notFound" | "unavailable" | "notPdf" | "tooLarge";
type Shown =
  | { readonly kind: "idle" | "busy" | Refused }
  | { readonly kind: "ready"; readonly revision: number; readonly bytes: Uint8Array<ArrayBuffer>; readonly map: FileMap };

const openBook = async (bytes: ArrayBuffer) =>
  (await import("../../../../../../src/components/editor/sources/proofs/pdf-pages")).openPdf(bytes);

/** The text of every page; null when the file does not open as a PDF. */
async function pagesOf(bytes: Uint8Array<ArrayBuffer>, open: NonNullable<FileMapDeps["open"]>): Promise<string[] | null> {
  let book: Awaited<ReturnType<typeof open>> | undefined;
  try {
    // PDF.js can transfer its input; the preview still needs the bytes.
    book = await open(bytes.slice().buffer);
    const pages: string[] = [];
    for (let n = 1; n <= book.count; n += 1) pages.push((await book.text(n)).map((run) => run.str).join(" "));
    return pages.length === 0 ? null : pages;
  } catch {
    return null;
  } finally {
    await book?.close().catch(() => undefined);
  }
}

/**
 * R-94: the map from a page of the submitted PDF to the recorded origin of its paragraphs. It opens only beside
 * the file it belongs to: the server says whether the SHA-256 is one of the live submission. The student and the
 * teacher mount this same component. The map is made here and is never written into a file, so no copy carries it.
 */
export default function SubmittedFileMap({ documentId, paragraphHref, deps = {} }: {
  documentId: string;
  /** The replay of one paragraph, with the way back to this page. */
  paragraphHref: (id: string) => string;
  deps?: FileMapDeps;
}) {
  const [shown, setShown] = useState<Shown>({ kind: "idle" });
  const [page, setPage] = useState(1);
  // Only the last file picked may answer.
  const turn = useRef(0);

  async function read(file: File): Promise<Shown> {
    if (file.size > MAX_BYTES) return { kind: "tooLarge" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const found = await (deps.find ?? findSubmittedFile)(documentId, bytes);
    if (found.kind !== "found") return found;
    const blocks = textBlocksOfDocument(JSON.parse(found.document));
    if (blocks === null) return { kind: "unavailable" };
    const pages = await pagesOf(bytes, deps.open ?? openBook);
    return pages === null ? { kind: "notPdf" } : { kind: "ready", revision: found.revision, bytes, map: mapFile(blocks, pages) };
  }

  async function pick(file: File | undefined) {
    if (file === undefined) return;
    const mine = ++turn.current;
    setShown({ kind: "busy" });
    setPage(1);
    const next = await read(file).catch((): Shown => ({ kind: "unavailable" }));
    if (mine === turn.current) setShown(next);
  }

  const here = shown.kind === "ready" ? passagesOn(shown.map, page) : [];
  return (
    <section className={styles.map} aria-labelledby="karta-datoteke" data-submitted-file-map data-print-hide>
      <h2 id="karta-datoteke">{t.title}</h2>
      <p className="note">{t.lead}</p>
      <TextField label={t.pick} type="file" accept="application/pdf,.pdf" busy={shown.kind === "busy"}
        onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void pick(file); }} />
      <p className="meta">{t.stays}</p>
      <div role="status">
        {shown.kind === "busy" && <p>{t.busy}</p>}
        {shown.kind === "ready" && <p>{t.found(shown.revision)}</p>}
        {shown.kind !== "idle" && shown.kind !== "busy" && shown.kind !== "ready" && <p data-refused={shown.kind}>{t[shown.kind]}</p>}
        {shown.kind === "otherFile" && <p className="note">{t.otherFileNote}</p>}
      </div>
      {shown.kind === "ready" && (
        <div className={styles.open}>
          <div><PdfPagePreview bytes={shown.bytes} onPage={setPage} /></div>
          <div>
            <h3>{t.onPage(page)}</h3>
            {here.length === 0 ? <p className="note">{t.noneOnPage}</p> : <ul className={styles.list}>
              {here.map((passage) => (
                <li key={passage.id}><a href={pinReplay(paragraphHref(passage.id), shown.revision)}>
                  {paragraphOriginMessages.place(passage.place, openingOf(passage.text))}
                </a></li>
              ))}
            </ul>}
            {shown.map.unplaced > 0 && <p className="meta">{t.unplaced(shown.map.unplaced)}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
