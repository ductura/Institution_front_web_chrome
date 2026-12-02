"use client";

// ED-CIJELI (§1.12 "Predano", B06, prototype mentor3.js): a submitted work shows its bar and the read-only text of the
// revision that was submitted, not only a note. The text comes from work.version.get for the receipt's document and
// revision; when the server does not answer the bar stays and the text says so (never invented).
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { textBlocksOfDocument, type TextBlock } from "../../teacher/provenance/marked-text";

import { submittedWorkHr as t } from "./submitted-work.messages.hr";

type Shown = { kind: "loading" } | { kind: "text"; blocks: readonly TextBlock[] } | { kind: "unavailable" };

export async function readSubmittedText(documentId: string, revision: number): Promise<readonly TextBlock[] | null> {
  try {
    const answer = await createApi()("work.version.get", { params: { documentId, revision: String(revision) }, query: {}, body: undefined });
    if (!answer.ok || !("document" in answer.body)) return null;
    return textBlocksOfDocument(JSON.parse(answer.body.document));
  } catch {
    return null;
  }
}

export function SubmittedWork({ documentId, revision }: { documentId: string | undefined; revision: number | undefined }) {
  const [shown, setShown] = useState<Shown>(documentId === undefined || revision === undefined ? { kind: "unavailable" } : { kind: "loading" });
  useEffect(() => {
    if (documentId === undefined || revision === undefined) { setShown({ kind: "unavailable" }); return; }
    let live = true;
    void readSubmittedText(documentId, revision).then((blocks) => {
      if (live) setShown(blocks === null ? { kind: "unavailable" } : { kind: "text", blocks });
    });
    return () => { live = false; };
  }, [documentId, revision]);

  const words = shown.kind === "text" ? shown.blocks.reduce((n, b) => n + (b.text.trim() === "" ? 0 : b.text.trim().split(/\s+/).length), 0) : null;
  return (
    <div data-submitted-work="">
      <div role="toolbar" aria-label={t.bar} aria-disabled="true" data-submitted-bar="">
        <span>{t.barNote}</span>
        {words !== null && <span> {t.words.replace("{count}", String(words))}</span>}
      </div>
      {shown.kind === "loading" && <p role="status">{t.loading}</p>}
      {shown.kind === "unavailable" && <p role="status">{t.unavailable}</p>}
      {shown.kind === "text" && (
        <article aria-label={t.text} data-submitted-text="">
          {shown.blocks.map((b) => (b.heading ? <h3 key={b.id}>{b.text}</h3> : <p key={b.id}>{b.text}</p>))}
        </article>
      )}
    </div>
  );
}
