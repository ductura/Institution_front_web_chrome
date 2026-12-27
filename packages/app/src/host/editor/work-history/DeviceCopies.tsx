"use client";

// OPORAVAK-SLANJA: the texts of this device that the author replaced with the server's version, in "Povijest rada": a row
// for each and its text only for reading. The text goes back into the work only by the author's own paste.
import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";

import { useLocalEditorIfAny, useLocalKeptCopies } from "@/components/editor/LocalDocument";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { workText } from "@/components/editor/work-text";
import { OglEntry, OglIcon, OglNote, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { savedJson, savedWork } from "../../shared/work-paper/saved-work";
import { copyText } from "../ogl-alati/copy-text";
import { workHistoryHr as t } from "./messages.hr";
import { TextPaper } from "./VersionPaper";
import styles from "./WorkHistory.module.css";

export type DeviceCopy = { readonly id: number; readonly at: string; readonly document: string };

/** The copy as the plain text of a work, by the schema of the open one; "" when it cannot be read. */
function textOf(editor: Editor | null, document: string): string {
  try {
    const json = savedJson(document);
    return editor === null || json === null ? "" : workText(editor.schema.nodeFromJSON(json));
  } catch {
    return "";
  }
}

/** The copies of the open work, newest first, read each time the window opens; "failed" when the device does not give them. */
export function useDeviceCopies(open: boolean): readonly DeviceCopy[] | "failed" {
  const read = useLocalKeptCopies();
  // A new opening or a different journal invalidates the previous answer before effects run.
  const request = useMemo(() => ({ read: open ? read : null }), [open, read]);
  const [answer, setAnswer] = useState<{ request: typeof request; copies: readonly DeviceCopy[] | "failed" } | null>(null);
  useEffect(() => {
    if (request.read === null) return undefined;
    let live = true;
    void request.read().then((found) => {
      if (!live) return;
      // A text the author kept went into the work, so it is not listed.
      const copies = found === null ? "failed" : found.filter(({ keep, kept }) => keep === undefined && kept === undefined)
        .map(({ id, decidedAt, document }) => ({ id, at: decidedAt, document: JSON.stringify(document) }));
      setAnswer({ request, copies });
    });
    return () => { live = false; };
  }, [request]);
  return answer?.request === request ? answer.copies : [];
}

export function DeviceCopyRows({ copies, day, onOpen }: { copies: readonly DeviceCopy[] | "failed"; day: (at: string) => string; onOpen: (copy: DeviceCopy) => void }) {
  if (copies === "failed") return <OglNote role="alert">{t.deviceFailed}</OglNote>;
  if (copies.length === 0) return null;
  return (
    <section aria-labelledby="work-history-device" data-device-copies>
      <h3 id="work-history-device">{t.deviceTitle}</h3>
      <ul className={styles.list}>
        {copies.map((copy) => (
          <li key={copy.id}><OglEntry icon="FileText" title={t.deviceRow} small={t.deviceSmall(day(copy.at))} onClick={() => onOpen(copy)} /></li>
        ))}
      </ul>
      <OglNote>{t.deviceInfo}</OglNote>
    </section>
  );
}

export function DeviceCopyView({ copy, format, onBack }: { copy: DeviceCopy; format: PageFormat | undefined; onBack: () => void }) {
  const [said, setSaid] = useState<{ readonly text: string; readonly ok: boolean } | null>(null);
  const editor = useLocalEditorIfAny();
  const work = useMemo(() => savedWork(copy.document), [copy]);
  const text = useMemo(() => textOf(editor, copy.document), [editor, copy]);
  const put = async () => {
    const done = await copyText("", text);
    setSaid(done.kind === "copied" ? { text: t.deviceCopied, ok: true } : { text: t.deviceNotCopied, ok: false });
  };
  return (
    <>
      <div className={styles.head}>
        <div className={`${o.flex} ${o.wrap}`}>
          {text.trim() === "" ? null : <button type="button" className={o.soft} onClick={() => void put()}><OglIcon name="Copy" />{t.deviceCopy}</button>}
        </div>
        {said === null ? null : <p role={said.ok ? "status" : "alert"}>{said.text}</p>}
      </div>
      <OglNote>{t.deviceHelp}</OglNote>
      {work === null ? <OglNote role="alert">{t.deviceUnreadable}</OglNote> : <TextPaper work={work} name={t.deviceRow} revision={copy.id} format={format} flat />}
      <div className={o.foot}><button type="button" className={o.quiet} onClick={onBack}><OglIcon name="History" />{t.back}</button></div>
    </>
  );
}
