"use client";

import type { Editor } from "@tiptap/core";
import { useMemo } from "react";

import { Button } from "@ductura/ui";

import { useSettledDoc } from "../../../../../../src/components/editor/use-editor-read.ts";
import { commentsHr as t } from "./messages.hr";
import { nextPlace, samePlaces } from "./same-elsewhere";
import styles from "./comments.module.css";

/** Uredjivac-paneli: after an accepted suggestion, how often the replaced expression still stands in the work. Nothing is changed by itself. */
export function SameElsewhere({ editor, text, onClose }: { editor: Editor; text: string; onClose: () => void }) {
  const doc = useSettledDoc(editor);
  const left = useMemo(() => (doc ? samePlaces(doc, text).length : 0), [doc, text]);
  if (left === 0) return null;
  const show = () => {
    const place = nextPlace(samePlaces(editor.state.doc, text), editor.state.selection.to);
    if (!place) return;
    const chain = editor.chain();
    (place.atom ? chain.setNodeSelection(place.from) : chain.setTextSelection({ from: place.from, to: place.to })).scrollIntoView().run();
    editor.view.focus();
  };
  return <div className={styles.same} data-same-elsewhere="">
    <p role="status">{t.same.found(text, left)}</p>
    <div><Button tone="ghost" size="dense" onClick={show}>{t.same.show}</Button><Button tone="ghost" size="dense" onClick={onClose}>{t.same.close}</Button></div>
  </div>;
}
