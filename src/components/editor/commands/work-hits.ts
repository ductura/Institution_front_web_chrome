import type { Editor } from "@tiptap/core";

import { findLiteral } from "@/domain/text/find-literal";
import { searchDocument, type SearchMatch } from "@/editor";
import { PAGED_KEY } from "../../../../packages/app/src/host/editor/paged/paged-plugin";
import { pageOfBreaks, sheetPrikazi } from "../../../../packages/app/src/host/editor/toc/SheetToc";
import { tocHr } from "../../../../packages/app/src/host/editor/toc/messages.hr";
import { chapterNameAt } from "../chapter-at";
import { snippet } from "../find-replace/find-replace-model";
import { MAX_SEARCH_ONLY } from "./all-tools-logic";

type WorkHit = { id: string; label: string; note: string; run: () => void };
type Match = SearchMatch & { caption?: string };

// SVI-ALATI B: a snippet in this open sheet only. The id contains no query or text.
export function workHits(editor: Editor | null, query: string): WorkHit[] {
  const text = query.trim();
  if (!editor || editor.isDestroyed || !text) return [];
  const { doc } = editor.state;
  const result = searchDocument(doc, { text, matchCase: false, ignoreDiacritics: true });
  if (!result) return [];

  // Numbered captions are drawn outside the text searched by Find.
  const items = sheetPrikazi(doc);
  const hits: Match[] = [];
  for (const [prefix, list] of [[tocHr.sheetTable, items.tables], [tocHr.sheetFigure, items.figures], [tocHr.sheetListing, items.listings]] as const) {
    for (const { pos, n, title } of list) {
      const shown = prefix === tocHr.sheetTable ? title.replace(/^tablica\s+\d+[.:](?:\s+|$)/iu, "")
        : prefix === tocHr.sheetFigure ? title.replace(/^slika\s+\d+[.:](?:\s+|$)/iu, "") : title;
      const caption = `${prefix} ${n}. ${shown || tocHr.sheetPrikazUntitled}`;
      if (findLiteral(caption, result.query, 1).length) hits.push({ from: pos, to: pos + 1, blockId: null, caption });
    }
  }
  hits.push(...result.matches.slice(0, MAX_SEARCH_ONLY));
  const pageOf = pageOfBreaks(PAGED_KEY.getState(editor.state));
  return hits.sort((a, b) => a.from - b.from).slice(0, MAX_SEARCH_ONLY).map((hit, index) => {
    const { from, to, field } = hit;
    const chapter = chapterNameAt(doc, from);
    const page = pageOf(from);
    const note = [chapter, page === null ? null : `stranica ${page}`].filter(Boolean).join(", ");
    let label: string;
    if (field) {
      const attrs = doc.nodeAt(from)!.attrs;
      const value: string = field.cell ? attrs.rows[field.cell[0]][field.cell[1]] : attrs.text;
      label = value.slice(Math.max(0, field.from - 30), field.to + 30).replace(/\s+/gu, " ").trim();
    } else label = hit.caption ?? snippet(doc, hit);
    return {
      id: `work-hit-${from}-${index}`, label, note,
      run() {
        // A later edit invalidates these positions. Never jump to unrelated text.
        if (editor.isDestroyed || editor.state.doc !== doc) return;
        const chain = editor.chain();
        if (field || hit.caption) chain.setNodeSelection(from);
        else chain.setTextSelection({ from, to });
        chain.scrollIntoView().focus().run();
      },
    };
  });
}
