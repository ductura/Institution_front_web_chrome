import type { Node as PmNode } from "@tiptap/pm/model";

import { currentHeading, numberedHeadings, type NumberedHeading } from "@/editor";
import { messagesHr } from "@/lib/i18n/messages.hr";

// A ProseMirror document is immutable. Cursor moves and multiple comment cards share one projection.
const byDocument = new WeakMap<PmNode, NumberedHeading[]>();

function headingsOf(doc: PmNode) {
  let headings = byDocument.get(doc);
  if (!headings) {
    headings = numberedHeadings(doc).filter(({ level }) => level <= 2);
    byDocument.set(doc, headings);
  }
  return headings;
}

/** H1 and H2 start chapters. Deeper headings stay inside the current chapter. */
export function chapterAt(doc: PmNode, pos: number) {
  const headings = headingsOf(doc);
  const index = currentHeading(headings, pos);
  const heading = headings[index];
  if (!heading) return null;
  const number = heading.number && !heading.number.endsWith(".") ? heading.number + "." : heading.number;
  const title = heading.title || messagesHr.outline.untitledHeading;
  return { title: number ? number + " " + title : title, from: heading.pos, to: headings[index + 1]?.pos ?? doc.content.size };
}

/** The card header uses the same boundary, without the chapter number. */
export function chapterNameAt(doc: PmNode, pos: number): string | null {
  const headings = headingsOf(doc);
  const heading = headings[currentHeading(headings, pos)];
  return heading ? heading.title || messagesHr.outline.untitledHeading : null;
}
