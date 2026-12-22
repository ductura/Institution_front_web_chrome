"use client";

// ED-OGL-3b: the sample's text overviews (tools.js `explain`) as one modal with the sample's markup: a scope switch, then
// entries that take the writer to the place. The entries are made from the open document (text-review.ts).
import { useMemo, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";

import { OglButton, OglEmpty, OglIcon, OglInfoBox, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { chapterAt } from "../right/pregled-model";
import { oglViewsHr as t } from "./messages.hr";
import styles from "./OglViews.module.css";
import { findTerm, holeRows, outlineRows, seamRows, termRows, type ReviewScope } from "./text-review";
import type { OglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";

// The sample's own icons that the shared modal file does not carry.
const EXTRA_GLYPHS: Record<string, string> = {
  PencilLine: '<path d="M13 21h8"/><path d="m15 5 4 4"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  Waypoints: '<path d="m10.586 5.414-5.172 5.172"/><path d="m18.586 13.414-5.172 5.172"/><path d="M6 12h12"/><circle cx="12" cy="20" r="2"/><circle cx="12" cy="4" r="2"/><circle cx="20" cy="12" r="2"/><circle cx="4" cy="12" r="2"/>',
};

function Glyph({ name, size = 18 }: { name: string; size?: number }) {
  const markup = EXTRA_GLYPHS[name];
  if (!markup) return <OglIcon name={name} size={size} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: markup }} />;
}

/** The sample's `entry(a, icon, title, small)`. */
function Entry({ icon, title, small, onClick }: { icon: string; title: string; small?: string; onClick: () => void }) {
  return (
    <button type="button" className={oglStyles.entry} onClick={onClick}>
      <Glyph name={icon} />
      <span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      <OglIcon name="ChevronRight" size={15} />
    </button>
  );
}

export function TextViewsDialog({ editor, view, onClose }: { editor: Editor; view: OglView; onClose: () => void }) {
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
    body = rows.map((r) => <Entry key={r.pos} icon="Pilcrow" title={r.title} small={t.outlineSmall(r.heading, r.words, r.citations)} onClick={() => goTo(r.pos)} />);
    if (rows.length === 0) body = null;
  } else if (view === "seams") {
    const rows = seamRows(doc, scope, chapter);
    body = rows.length === 0 ? null : rows.map((r) => <Entry key={r.pos} icon="Waypoints" title={r.end} small={r.start} onClick={() => goTo(r.pos)} />);
  } else if (view === "terms") {
    const { abbreviations, terms } = termRows(doc, scope, chapter);
    body = abbreviations.length === 0 && terms.length === 0 ? null : (
      <>
        {abbreviations.length > 0 ? <OglInfoBox title={t.abbreviations} body={abbreviations.join(", ")} /> : null}
        {terms.map((r) => (
          <button key={r.term} type="button" className={styles.row} onClick={() => {
            const hit = findTerm(editor.state.doc, r.term, editor.state.selection.to);
            if (hit) select(hit.from, hit.to);
          }}><OglIcon name="Search" /><span>{r.term}</span><small>{t.termCount(r.count)}</small></button>
        ))}
      </>
    );
  } else {
    const rows = holeRows(editor.state.doc);
    body = rows.length === 0 ? null : rows.map((r) => <Entry key={r.from} icon="PencilLine" title={r.text || t.hole} onClick={() => select(r.from, r.to)} />);
  }

  const scoped = view !== "holes";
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
