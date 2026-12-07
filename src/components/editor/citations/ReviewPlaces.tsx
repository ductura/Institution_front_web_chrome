"use client";

import { useMemo, useState } from "react";
import { Button, Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/react";

import { useSettledDoc } from "../use-editor-read";

import { citationMessagesHr as t } from "./messages.hr";
import { reviewPlaces } from "./review-places";
import styles from "./ReviewPlaces.module.css";

export function ReviewPlaces({ editor }: { editor: Editor | null }) {
  const [open, setOpen] = useState(false);
  // Read again once typing pauses: the places are looked for in the whole work (Daniel 7. 12.: letters lagged).
  const doc = useSettledDoc(editor);
  const places = useMemo(() => doc ? reviewPlaces(doc) : [], [doc]);
  const close = () => setOpen(false);
  if (!editor || editor.isDestroyed) return null;

  return <>
    {/* ED-CIJELI: the prototype's status link (app.js 439, editor.css .status .err): the status bar draws it red and underlined (StatusBar.module.css). */}
    <button type="button" data-bare="" {...(places.length ? { "data-err": "" } : {})} onClick={() => setOpen(true)} aria-haspopup="dialog">
      {places.length ? t.reviewCount.replace("{count}", String(places.length)) : t.review}
    </button>
    <Dialog open={open} title={t.review} onClose={close}
      actions={<Button onClick={close}>{t.close}</Button>}>
      {places.length ? <>
        <p>{t.reviewIntro}</p>
        <ul className={styles.list}>
          {places.map(({ from, to, chapter, context }) => <li key={from}>
            <button type="button" className={styles.row} onClick={() => {
              if (editor.isDestroyed || editor.state.doc !== doc) return;
              close();
              editor.chain().setTextSelection({ from, to }).scrollIntoView().focus().run();
            }}>
              <span className={styles.badge} aria-hidden="true">!</span>
              <span>
                <b className={styles.chapter}>{chapter ? t.chapter.replace("{number}", chapter) : t.beforeChapter}</b>
                <span className={styles.context}>{context}</span>
              </span>
            </button>
          </li>)}
        </ul>
      </> : <p>{t.reviewEmpty}</p>}
    </Dialog>
  </>;
}
