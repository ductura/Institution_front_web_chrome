"use client";

// ED-OGL-3b: the sample's text overviews (tools.js `explain`) as one modal with the sample's markup: a scope switch, then
// entries that take the writer to the place. The entries are made from the open document (text-review.ts).
import { useMemo, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";

import { OglButton, OglEmpty, OglIcon, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { headingsOf } from "../assistant-chat/DefenseDialog";
import { promptFor } from "../assistant-chat/defense-prompts";
import { chapterAt } from "../right/pregled-model";
import { OglLead, OglRow } from "./OglRow";
import { oglViewsHr as t } from "./messages.hr";
import styles from "./OglViews.module.css";
import { findTerm, holeRows, outlineRows, seamRows, termRows, type ReviewScope } from "./text-review";
import type { OglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";

export function TextViewsDialog({ editor, view, onClose }: { editor: Editor; view: Exclude<OglView, "defense">; onClose: () => void }) {
  const [scope, setScope] = useState<ReviewScope>("all");
  const doc = useMemo(() => readReviewDoc(editor.state.doc), [editor]);
  const chapter = useMemo(() => chapterAt(doc, editor.state.selection.from), [doc, editor]);

  const select = (from: number, to = from) => {
    if (editor.isDestroyed) return;
    editor.chain().setTextSelection({ from, to }).scrollIntoView().focus().run();
    onClose();
  };
  const goTo = (pos: number) => select(Math.min(pos + 1, editor.state.doc.content.size));

  let body: ReactNode;
  if (view === "outline") {
    const rows = outlineRows(doc, scope, chapter, t.noHeading);
    body = rows.map((r) => <OglRow key={r.pos} icon="Pilcrow" title={r.title} small={t.outlineSmall(r.heading, r.words, r.citations)} onClick={() => goTo(r.pos)} />);
    if (rows.length === 0) body = null;
  } else if (view === "seams") {
    const rows = seamRows(doc, scope, chapter);
    body = rows.length === 0 ? null : rows.map((r) => <OglRow key={r.pos} icon="Waypoints" title={r.end} small={r.start} onClick={() => goTo(r.pos)} />);
  } else if (view === "terms") {
    const { abbreviations, terms } = termRows(doc, scope, chapter);
    body = abbreviations.length === 0 && terms.length === 0 ? null : (
      <>
        {abbreviations.length > 0 ? <OglLead title={t.abbreviations}>{abbreviations.join(", ")}</OglLead> : null}
        {terms.map((r) => (
          <button key={r.term} type="button" className={styles.row} onClick={() => {
            const hit = findTerm(editor.state.doc, r.term, editor.state.selection.to);
            if (hit) select(hit.from, hit.to);
          }}><OglIcon name="Search" /><span>{r.term}</span><small>{t.termCount(r.count)}</small></button>
        ))}
      </>
    );
  } else if (view === "helpWriting") {
    const rows = headingsOf(editor);
    body = rows.length === 0 ? null : rows.map((r) => <OglRow key={r.pos} icon="Lightbulb" title={r.text} small={promptFor(r.text)} onClick={() => goTo(r.pos)} />);
  } else {
    const rows = holeRows(editor.state.doc);
    body = rows.length === 0 ? null : rows.map((r) => <OglRow key={r.from} icon="PencilLine" title={r.text || t.hole} onClick={() => select(r.from, r.to)} />);
  }

  const scoped = view !== "holes" && view !== "helpWriting";
  const labels = view === "seams" ? [t.scope.between, t.scope.within] : [t.scope.all, t.scope.chapter];
  return (
    <OglModal title={t.titles[view]} wide onClose={onClose} closeLabel={t.close}>
      {scoped ? (
        <div className={`${oglStyles.flex} ${oglStyles.wrap}`}>
          <OglButton kind={scope === "all" ? "primary" : "soft"} aria-pressed={scope === "all"} onClick={() => setScope("all")}>{labels[0]}</OglButton>
          <OglButton kind={scope === "chapter" ? "primary" : "soft"} aria-pressed={scope === "chapter"} onClick={() => setScope("chapter")}>{labels[1]}</OglButton>
        </div>
      ) : null}
      {body ?? <OglEmpty>{t.empty}</OglEmpty>}
    </OglModal>
  );
}
