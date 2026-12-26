"use client";

// ED-101 (prototype toolbar2.js cntHole, cntCmt, cntSrc, tbSend): the counters on the bar jump to the next place of
// their kind; "Pošalji mentoru" opens "Prije slanja mentoru" with what still waits. Nothing here changes the text.
import { startTransition, useEffect, useRef, useState } from "react";
import { Button, Popover } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEscLayer } from "@/components/editor/esc-layers";
import type { Transaction } from "@tiptap/pm/state";

import { commentHighlightKey } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { allPlaces, isUnsourced, nextPlace, placeFrom, type Place } from "../marks/marks-model";
import { requestDialog } from "@/components/editor/commands/dialog-request";
import { COUNTER_KIND, counterButtons, countsOf, sendRows, waiting, type CounterId, type Counts } from "./counters";
import { toolbarBehaviourHr as hr } from "./messages.hr";
import { anchorBox } from "./toolbar-fit";
import { toolbarGlyph } from "./ToolbarGlyph";
import { trailingDebounce } from "../trailing-debounce";
import styles from "./ToolbarBehaviour.module.css";

// ED-DIZ (alatna traka, Daniel 9. 12.): what each counter counts, in one word, for the wide bar.
// 1, 21, 31... take the singular: 1 komentar, 2 komentara, 5 komentara.
const counterWord = (id: CounterId, n: number): string => {
  const one = n % 10 === 1 && n % 100 !== 11;
  return id === "cntHole" ? "za provjeru" : id === "cntCmt" ? (one ? "komentar" : "komentara") : one ? "izvor" : "izvora";
};
const NONE: Counts = { cntHole: 0, cntCmt: 0, cntSrc: 0, typed: 0 };

function placesOf(editor: Editor): Place[] {
  const set = commentHighlightKey.getState(editor.state);
  const comments = set ? set.find().map((d) => ({ from: d.from, to: d.to })) : [];
  return allPlaces(editor.state.doc, comments);
}

/** The counts, read again on every transaction and kept while they stay the same. */
function useCounts(editor: Editor | null): Counts {
  const [counts, setCounts] = useState<Counts>(NONE);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    // A transition (Daniel 7. 12.: at most 20 ms a letter): the read runs inside the browser's input event,
    // where React would draw the toolbar before the letter.
    const read = () => {
      const next = countsOf(placesOf(editor), (p) => isUnsourced(editor.state.doc, p));
      startTransition(() => setCounts((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next)));
    };
    // The places are found over the whole document: after a change of the text they are read once per pause.
    // A transaction that leaves the text alone (comments arriving, a moved selection) reads at once: the text places
    // are kept per document, so only the comments are counted again.
    const settled = trailingDebounce(read);
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.docChanged) settled.run();
      else read();
    };
    read();
    editor.on("transaction", onTransaction);
    return () => { editor.off("transaction", onTransaction); settled.cancel(); };
  }, [editor]);
  return counts;
}

/** Puts the selection on the next place of the counter's kind, wrapping to the first. */
export function jumpToNext(editor: Editor | null, id: CounterId): boolean {
  if (!editor || editor.isDestroyed) return false;
  // IDE-R3: citations without a source open their window at each place; a page without marks only jumps.
  if (id === "cntSrc" && requestDialog("unsourced")) return true;
  const target = id === "cntSrc"
    ? placeFrom(placesOf(editor).filter((p) => isUnsourced(editor.state.doc, p)), editor.state.selection.to)
    : nextPlace(placesOf(editor), COUNTER_KIND[id], editor.state.selection.to);
  if (!target) return false;
  editor.chain().setTextSelection({ from: target.from, to: target.to }).scrollIntoView().focus().run();
  return true;
}

export function ToolbarCounters({ editor, assignmentId, canSend = true }: { editor: Editor | null; assignmentId?: string; canSend?: boolean }) {
  const counts = useCounts(editor);
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [viaMore, setViaMore] = useState(false);
  useEscLayer(open, () => setOpen(false), { popover: true, returnTo: () => anchor.current });
  const total = waiting(counts);
  const rows = sendRows(counts);
  const go = (id: CounterId) => { setOpen(false); jumpToNext(editor, id); };

  return (
    <span role="group" aria-label={hr.counters} data-counters="" className={styles.counters}>
      <span data-tool-sep="" aria-hidden="true" />
      {counterButtons(counts).map((b) => (
        <Button key={b.id} tone="quiet" data-counter={b.id} title={b.tip} aria-label={`${b.label}: ${b.count}`} onClick={() => go(b.id)}>
          {toolbarGlyph(b.id)} <span className={styles.count} aria-hidden="true">{b.count}</span>
          {/* ED-DIZ (alatna traka, Daniel 9. 12.): a short word, drawn only on a very wide bar; the aria-label names the counter. */}
          <span className={styles.counterWord} aria-hidden="true">{counterWord(b.id, b.count)}</span>
        </Button>
      ))}
      {canSend && <>
      {total > 0 && <span data-tool-sep="" aria-hidden="true" />}
      <Button ref={anchor} tone="quiet" data-tool="send" aria-haspopup="dialog" aria-expanded={open} title={hr.tbSendTip}
        aria-label={total ? `${hr.tbSend}: ${total}` : hr.tbSend}
        onClick={(e) => { setViaMore(e.currentTarget.hasAttribute("data-folded")); setOpen((o) => !o); }}>
        {hr.tbSend}{total ? <>{" "}<span className={styles.count} aria-hidden="true">{total}</span></> : null}
      </Button>
      {/* Opened from Više while the button is folded into it: the list opens under Više. */}
      <Popover open={open} anchor={anchor} getAnchorRect={viaMore ? () => anchorBox(anchor.current ?? document.body) : undefined}
        label={hr.sendTitle} onClose={() => setOpen(false)}>
        <h3>{hr.sendTitle}</h3>
        {rows.length ? (
          <ul>{rows.map((r) => (
            <li key={r.id}><Button tone="quiet" onClick={() => go(r.id)}>{r.text} <small>{r.note}</small></Button></li>
          ))}</ul>
        ) : <p>{hr.sendNothing}</p>}
        {rows.length > 0 && <p>{hr.sendNotBlocking}</p>}
        {editor?.isEditable && assignmentId && <a href={`/aplikacija/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`}>{hr.tbSend}</a>}
        <Button tone="quiet" onClick={() => setOpen(false)}>{hr.sendClose}</Button>
      </Popover>
      </>}
    </span>
  );
}
