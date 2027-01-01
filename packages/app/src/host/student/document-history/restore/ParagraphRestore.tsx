"use client";

import { useEffect, useState } from "react";

import { OglNote, oglStyles as o } from "../../../../../../../src/components/editor/ogl-dialog/parts";
import { restoreMessages as m } from "./messages.hr";
import type { MissingParagraph } from "./paragraph";
import type { ParagraphRestoring } from "./use-paragraph-restore";

type Done = { readonly undo: () => boolean; readonly state: "restored" | "undone" | "kept" };

/** Under an opened earlier version: the paragraphs the work no longer has, each read in full before it is put back. */
export function ParagraphRestore({ revision, restoring }: { revision: number; restoring: ParagraphRestoring }) {
  const [rows, setRows] = useState<readonly MissingParagraph[] | "loading" | "failed">("loading");
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    restoring.read(revision).then((read) => { if (live) setRows(read ?? "failed"); }, () => { if (live) setRows("failed"); });
    return () => { live = false; };
  }, [restoring, revision, round]);

  if (rows === "loading") return null;
  if (rows === "failed") return <OglNote role="alert">{m.paragraphsFailed}</OglNote>;
  if (rows.length === 0 && done === null) return null;
  return (
    <section data-paragraph-restore={revision}>
      {done === null ? null : (
        <div className={`${o.flex} ${o.wrap}`}>
          <p role="status">{done.state === "restored" ? m.paragraphRestored : done.state === "undone" ? m.paragraphUndone : m.paragraphKept}</p>
          {done.state === "restored" ? (
            <button type="button" className={o.soft} onClick={() => {
              setDone({ ...done, state: done.undo() ? "undone" : "kept" });
              setRound((n) => n + 1);
            }}>{m.paragraphUndo}</button>
          ) : null}
        </div>
      )}
      {failed ? <OglNote role="alert">{m.paragraphNotRestored}</OglNote> : null}
      {rows.length === 0 ? null : (
        <details>
          <summary>{m.missingParagraphs(rows.length)}</summary>
          <ol>
            {rows.map((row) => (
              <li key={row.id}>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.text}</p>
                <p>{row.after === null ? m.paragraphToStart : m.paragraphAfter(row.after.length > 60 ? `${row.after.slice(0, 60)}…` : row.after)}</p>
                <button type="button" className={o.soft} onClick={() => {
                  const undo = restoring.restore(revision, row.id);
                  setFailed(undo === null);
                  if (undo !== null) setDone({ undo, state: "restored" });
                  setRound((n) => n + 1);
                }}>{m.restoreParagraph}</button>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
