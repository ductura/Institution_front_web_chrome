"use client";

import type { ReactNode } from "react";

import type { ReferenceStyle } from "../work-style";
import { v4ViewMessages as text } from "../../../shared/work-paper/messages.hr";

/** The footnotes of a submitted document, numbered as in its text (ED-PREDAJE-PRIKAZ). */
export function FootnoteList({ notes, formatted }: { notes: readonly string[]; formatted?: ReadonlyMap<number, ReactNode> }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="v4-footnotes-h" data-notes="footnotes">
      <h4 id="v4-footnotes-h">{text.footnotesTitle}</h4>
      <ol>{notes.map((note, i) => <li key={i}>{formatted?.get(i) ?? note}</li>)}</ol>
    </section>
  );
}

/** The literature of a submitted document: the cited sources, once each, in the style's order. A numeric style's entry carries its own number, so the list draws no bullet. */
export function LiteratureList({ entries, id = "v4-literature-h", style }: { entries: readonly string[]; id?: string; style?: ReferenceStyle }) {
  if (entries.length === 0) return null;
  const numbered = style?.style.style === "numeric";
  return (
    <section aria-labelledby={id} data-notes="literature">
      <h4 id={id}>{text.literatureTitle}</h4>
      <ul role="list" style={numbered ? { listStyle: "none", paddingLeft: 0 } : undefined}>
        {entries.map((entry, i) => <li key={i} style={numbered ? { paddingLeft: "1.6em", textIndent: "-1.6em" } : undefined}>{entry}</li>)}
      </ul>
    </section>
  );
}
