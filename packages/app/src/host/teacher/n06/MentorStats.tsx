"use client";

import { useMemo } from "react";
import { OglEntry, OglInfoBox, OglNote } from "@/components/editor/ogl-dialog/parts";
import { blockText, type LiveBlock, type LiveTextDocument } from "@/components/teacher/comment-place";
import { dialogsBHr } from "../../editor/dialogs-b/messages.hr";
import { countWords, estimatePages, readingMinutes } from "../../editor/ogl-alati/word-count";

const t = dialogsBHr.stats;
const number = new Intl.NumberFormat("hr-HR");

// Use the reader's verified document, not the latest revision or a DOM containing annotations.
// Match the student counter: footnotes contribute words, only the main text contributes characters.
function measure(doc: LiveTextDocument) {
  const chapters: { id: string; title: string; words: number }[] = [];
  let words = 0, chars = 0;
  function add(text: string, extra = 0) {
    const n = countWords(text) + extra;
    words += n;
    chars += text.replace(/\n/g, "").length;
    const chapter = chapters.at(-1);
    if (chapter) chapter.words += n;
  }
  function block(node: LiveBlock) {
    if (node.type === "heading") {
      chapters.push({ id: node.id, title: blockText(node).trim() || t.unnamed, words: 0 });
      return;
    }
    let notes = 0;
    for (const child of node.children) if (child.type === "footnote") notes += countWords(child.text);
    add(blockText(node), notes);
  }
  for (const node of doc.nodes) {
    if (node.type === "box") node.children.forEach(block);
    else if (node.type === "table") {
      for (const row of node.rows) for (const cell of row) add(cell);
    } else if ("children" in node) block(node);
  }
  return { words, chars, chapters };
}

export function MentorStats({ doc, jump, onRules }: {
  doc?: LiveTextDocument | null;
  jump: (id: string) => void;
  onRules?: () => void;
}) {
  const stats = useMemo(() => doc ? measure(doc) : null, [doc]);
  return <div data-editor-look=""><div data-ogl="">
    {stats ? <>
      <OglInfoBox title={t.headline(number.format(stats.words))}>
        {number.format(stats.chars)} znakova u glavnom tekstu · oko {readingMinutes(stats.words)} min čitanja · oko {estimatePages(stats.words)} str.
      </OglInfoBox>
      <OglNote>{t.note}</OglNote>
      {stats.chapters.map(({ id, title, words }) =>
        <OglEntry key={id} icon="FileText" title={title} small={t.chapterWords(number.format(words))} onClick={() => jump(id)} />)}
    </> : <OglNote role="status">Statistika će biti dostupna nakon učitavanja teksta rada.</OglNote>}
    {onRules && <OglEntry icon="ListChecks" title={t.rules} onClick={onRules} />}
  </div></div>;
}
