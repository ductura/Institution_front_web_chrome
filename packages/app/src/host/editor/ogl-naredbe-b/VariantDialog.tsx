"use client";

/**
 * The sample's "Druga varijanta odlomka" (tools.js `variant`): the paragraph at the cursor, a field with its second wording,
 * the question to the mentor and "Zamijeni odlomak", which keeps the earlier wording among the snippets on this device.
 */
import type { Editor } from "@tiptap/core";
import { useRef, useState } from "react";

import { OglButton, OglField, OglFoot, OglInfoBox, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";

import { useStudentToast } from "../../student/toast/StudentToasts";
import { askComment } from "../comments/ask-comment";
import { leftHr } from "../left/messages.hr";
import { MAX_STASH, MAX_STASH_TEXT, parseStash, stashAdd, type StashItem } from "../left/left-model";
import { useDeviceValue } from "../left/use-left";
import { rewordParagraph, variantParagraph } from "./paragraph-variant";

const t = {
  none: "Varijanta odlomka",
  noneNote: "Postavi kursor u odlomak čiju varijantu želiš sačuvati.",
  title: "Druga varijanta odlomka",
  original: "Izvorni odlomak",
  text: "Tvoja druga verzija",
  note: "Izvorna verzija ostaje u isječcima. Zamjenom se uklanja oblikovanje promijenjenog dijela.",
  ask: "Pitaj mentora o varijanti",
  question: (text: string) => `Što mislite o ovoj varijanti odlomka?\n\n${text}`,
  cancel: "Odustani",
  replace: "Zamijeni odlomak",
  empty: "Upiši drugu varijantu.",
  same: "Druga varijanta jednaka je izvornom odlomku.",
  atoms: "U promijenjenom dijelu je navod, fusnota ili drugi umetak. Taj dio promijeni izravno u radu.",
  stale: "Odlomak se u međuvremenu promijenio. Zatvori prozor i otvori ga ponovno.",
  notKept: "Izvorni odlomak nije spremljen u isječke, zato nije zamijenjen.",
  done: "Odlomak je zamijenjen. Ranija varijanta je u isječcima.",
} as const;

const NONE: StashItem[] = [];
/** The comments card takes at most this many characters as its first text. */
const MAX_QUESTION = 2000;
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

export function VariantDialog({ editor, workId, onClose }: { editor: Editor; workId: string; onClose: () => void }) {
  const [paragraph] = useState(() => variantParagraph(editor));
  const [stash, setStash] = useDeviceValue("stash", workId, parseStash, NONE, "discard");
  const [text, setText] = useState(paragraph?.text ?? "");
  const [error, setError] = useState<string | undefined>();
  const field = useRef<HTMLTextAreaElement>(null);
  const toast = useStudentToast();
  if (paragraph === null || paragraph.text.trim() === "") return <OglModal title={t.none} onClose={onClose}><OglNote>{t.noneNote}</OglNote></OglModal>;

  const stands = () => !editor.isDestroyed && editor.isEditable && editor.state.doc.nodeAt(paragraph.from - 1) === paragraph.node;
  const replace = () => {
    if (text.trim() === "") return setError(t.empty);
    if (!stands()) return setError(t.stale);
    const tr = rewordParagraph(editor.state.tr, paragraph, text.replace(/\s*\n\s*/gu, " "));
    if (typeof tr === "string") return setError(t[tr]);
    // The earlier wording is kept first: without it the paragraph is not replaced.
    if (stash.length >= MAX_STASH) return setError(leftHr.stash.full);
    if (paragraph.text.length > MAX_STASH_TEXT) return setError(leftHr.stash.tooLong);
    if (!setStash(stashAdd(stash, paragraph.text, newId(), new Date().toISOString()))) return setError(t.notKept);
    editor.view.dispatch(tr.scrollIntoView());
    toast(t.done);
    onClose();
  };
  const ask = () => {
    if (text.trim() === "") return setError(t.empty);
    if (!stands()) return setError(t.stale);
    editor.commands.setTextSelection({ from: paragraph.from, to: paragraph.from + paragraph.node.content.size });
    onClose();
    requestPanel("comments");
    askComment(t.question(text.trim()).slice(0, MAX_QUESTION));
  };
  return (
    <OglModal title={t.title} onClose={onClose} initialFocus={field} error={error}>
      <OglInfoBox title={t.original} body={paragraph.text} />
      <OglField name={t.text}>
        <textarea ref={field} rows={4} value={text} onChange={(e) => { setText(e.currentTarget.value); setError(undefined); }} />
      </OglField>
      <OglNote>{t.note}</OglNote>
      <OglButton kind="soft" icon="MessageSquareText" onClick={ask}>{t.ask}</OglButton>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" icon="Replace" onClick={replace}>{t.replace}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
