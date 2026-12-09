"use client";

import { v4ViewMessages as text } from "./messages.hr";

/** The footnotes of a submitted document, numbered as in its text (ED-PREDAJE-PRIKAZ). */
export function FootnoteList({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="v4-footnotes-h" data-notes="footnotes">
      <h4 id="v4-footnotes-h">{text.footnotesTitle}</h4>
      <ol>{notes.map((note, i) => <li key={i}>{note}</li>)}</ol>
    </section>
  );
}

/** The literature of a submitted document: the cited sources, once each, in the style's order. */
export function LiteratureList({ entries, id = "v4-literature-h" }: { entries: readonly string[]; id?: string }) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby={id} data-notes="literature">
      <h4 id={id}>{text.literatureTitle}</h4>
      <ul>{entries.map((entry, i) => <li key={i}>{entry}</li>)}</ul>
    </section>
  );
}
