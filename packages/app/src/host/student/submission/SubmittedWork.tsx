"use client";

// ED-CIJELI (§1.12 "Predano", B06, prototype mentor3.js): a submitted work shows its bar, a row of disabled editor
// buttons, and the read-only text of the revision that was submitted, with its headings, bullet items, quotes and marks.
// The text comes from work.version.get for the receipt's document and revision; when the server does not answer the
// bar stays and the text says so (never invented). The editor instance is not needed: nothing here can edit.
import { Fragment, useEffect, useState, type ReactNode } from "react";

import { createApi } from "@/client/api";

import { submittedBlocksOf, wordsOf, type SubmittedBlock, type SubmittedRun } from "./submitted-text";
import { submittedWorkHr as t } from "./submitted-work.messages.hr";

type Shown = { kind: "loading" } | { kind: "text"; blocks: readonly SubmittedBlock[] } | { kind: "unavailable" };

export async function readSubmittedText(documentId: string, revision: number): Promise<readonly SubmittedBlock[] | null> {
  try {
    const answer = await createApi()("work.version.get", { params: { documentId, revision: String(revision) }, query: {}, body: undefined });
    if (!answer.ok || !("document" in answer.body)) return null;
    return submittedBlocksOf(JSON.parse(answer.body.document));
  } catch {
    return null;
  }
}

function Runs({ runs }: { runs: readonly SubmittedRun[] }): ReactNode {
  return runs.map((run, i) => {
    let node: ReactNode = run.text;
    if (run.sub) node = <sub>{node}</sub>;
    if (run.sup) node = <sup>{node}</sup>;
    if (run.italic) node = <em>{node}</em>;
    if (run.bold) node = <strong>{node}</strong>;
    return <Fragment key={i}>{node}</Fragment>;
  });
}

function Blocks({ blocks }: { blocks: readonly SubmittedBlock[] }): ReactNode {
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i]!;
    if (b.kind === "bullet") {
      const items: SubmittedBlock[] = [];
      while (i < blocks.length && blocks[i]!.kind === "bullet") { items.push(blocks[i]!); i += 1; }
      i -= 1;
      out.push(<ul key={items[0]!.id}>{items.map((item) => <li key={item.id}><Runs runs={item.runs} /></li>)}</ul>);
    } else if (b.kind === "heading") {
      const H = (`h${Math.min(b.level + 1, 6)}`) as "h2";
      out.push(<H key={b.id}><Runs runs={b.runs} /></H>);
    } else if (b.kind === "quote") {
      out.push(<blockquote key={b.id}><Runs runs={b.runs} /></blockquote>);
    } else {
      out.push(<p key={b.id}><Runs runs={b.runs} /></p>);
    }
  }
  return out;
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

  const words = shown.kind === "text" ? wordsOf(shown.blocks) : null;
  return (
    <div data-submitted-work="">
      <div role="toolbar" aria-label={t.bar} data-submitted-bar="">
        {t.tools.map((label) => <button key={label} type="button" disabled aria-label={label} title={label}>{label}</button>)}
        <span>{t.barNote}</span>
        {words !== null && <span> {t.words.replace("{count}", String(words))}</span>}
      </div>
      {shown.kind === "loading" && <p role="status">{t.loading}</p>}
      {shown.kind === "unavailable" && <p role="status">{t.unavailable}</p>}
      {shown.kind === "text" && (
        <article aria-label={t.text} data-submitted-text="">
          <Blocks blocks={shown.blocks} />
        </article>
      )}
    </div>
  );
}
