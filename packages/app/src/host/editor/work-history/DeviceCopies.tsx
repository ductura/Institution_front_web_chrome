"use client";

// OPORAVAK-SLANJA: the texts of this device that are not in the work, in "Povijest rada": those the author replaced with
// the server's version, and those the author kept that this device has no receipt for in a submitted work. A row for each, its text only for reading. The text goes back into the work only by the author's own paste.
import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";

import { useLocalEditorIfAny, useLocalKeptCopies } from "@/components/editor/LocalDocument";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { workText } from "@/components/editor/work-text";
import { outsideWork } from "../../../../../../packages/editor-core/src/journal/atomic-dexie-journal";
import { OglEntry, OglIcon, OglNote, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { savedJson, savedWork } from "../../shared/work-paper/saved-work";
import { copyText } from "../ogl-alati/copy-text";
import { workHistoryHr as t } from "./messages.hr";
import { TextPaper } from "./VersionPaper";
import styles from "./WorkHistory.module.css";

/** `keptByAuthor`: the author kept this text, and this device has no receipt that the submitted work has it. */
export type DeviceCopy = { readonly id: number; readonly at: string; readonly document: string; readonly keptByAuthor: boolean };
/** "failed": the device does not give them; "elsewhere": the tab that has the work open does. */
export type DeviceCopies = readonly DeviceCopy[] | "failed" | "elsewhere";
const NONE: DeviceCopies = [];

/** The copy as the plain text of a work, by the schema of the open one; "" when it cannot be read. */
function textOf(editor: Editor | null, document: string): string {
  try {
    const json = savedJson(document);
    return editor === null || json === null ? "" : workText(editor.schema.nodeFromJSON(json));
  } catch {
    return "";
  }
}

/** The copies of the open work, newest first, read each time the window opens. */
export function useDeviceCopies(open: boolean): DeviceCopies {
  const read = useLocalKeptCopies();
  // A new opening or a different journal invalidates the previous answer before effects run; a sign-out leaves no reader.
  const request = useMemo(() => ({ read: open ? read : null }), [open, read]);
  const [answer, setAnswer] = useState<{ request: typeof request; copies: DeviceCopies } | null>(null);
  useEffect(() => {
    if (request.read === null) return undefined;
    let live = true;
    void request.read().then((found) => {
      if (!live) return;
      // `kept` says only that the author chose the text; whether the work has it is in `unreceived`.
      const copies = found === null ? "failed" : found === "elsewhere" ? found : found.filter(outsideWork)
        .map(({ id, decidedAt, document, unreceived }) => ({ id, at: decidedAt, document: JSON.stringify(unreceived ?? document), keptByAuthor: unreceived !== undefined }));
      setAnswer({ request, copies });
    });
    return () => { live = false; };
  }, [request]);
  return answer?.request === request ? answer.copies : NONE;
}

export function DeviceCopyRows({ copies, day, onOpen }: { copies: DeviceCopies; day: (at: string) => string; onOpen: (copy: DeviceCopy) => void }) {
  if (copies === "failed") return <OglNote role="alert">{t.deviceFailed}</OglNote>;
  if (copies === "elsewhere") return <OglNote>{t.deviceElsewhere}</OglNote>;
  if (copies.length === 0) return null;
  return (
    <section aria-labelledby="work-history-device" data-device-copies>
      <h3 id="work-history-device">{t.deviceTitle}</h3>
      <ul className={styles.list}>
        {copies.map((copy) => (
          <li key={copy.id}><OglEntry icon="FileText" title={t.deviceRow} small={(copy.keptByAuthor ? t.deviceKeptSmall : t.deviceSmall)(day(copy.at))} onClick={() => onOpen(copy)} /></li>
        ))}
      </ul>
      <OglNote>{copies.some((copy) => copy.keptByAuthor) ? t.deviceKeptInfo : t.deviceInfo}</OglNote>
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
      <OglNote>{copy.keptByAuthor ? t.deviceKeptHelp : t.deviceHelp}</OglNote>
      {work === null ? <OglNote role="alert">{t.deviceUnreadable}</OglNote> : <TextPaper work={work} name={t.deviceRow} revision={copy.id} format={format} flat />}
      <div className={o.foot}><button type="button" className={o.quiet} onClick={onBack}><OglIcon name="History" />{t.back}</button></div>
    </>
  );
}
