"use client";

import { useMemo, useState } from "react";
import type { Node as PmNode } from "@tiptap/pm/model";
import { findNow, type Range } from "../own-sources/work-text";
import { pregledHr } from "../right/messages.hr";
import v from "../right/PregledViews.module.css";
import { tableNumbersHr as t } from "./messages.hr";
import { numbersOutsideMentionedTables } from "./table-numbers";

type Props = {
  readonly doc: PmNode; readonly from: number; readonly end: number;
  /** The document as it is at the click, which can be newer than the one that was read. */
  readonly now: () => PmNode | null;
  readonly onShow: (range: Range) => void;
};

/** Nothing at all when no sentence was compared with a table: there is nothing to say about such a work. */
export default function TableNumbers({ doc, from, end, now, onShow }: Props) {
  const { compared, found } = useMemo(() => numbersOutsideMentionedTables(doc, from, end), [doc, from, end]);
  const [changed, setChanged] = useState<PmNode | null>(null);
  if (compared === 0) return null;
  return (
    <section aria-label={t.title(found.length)} data-table-numbers="">
      <h3>{t.title(found.length)}</h3>
      <p className={v.intro}>{found.length === 0 ? t.clear : t.intro}</p>
      {found.length > 0 && (
        <ul className={v.list}>
          {found.map((f) => (
            <li key={`${f.pos}:${f.offset}`}><button type="button" className={v.row} onClick={() => {
              const current = now();
              const range = current && findNow(current, f.pos, f.offset, f.number);
              if (range) onShow(range); else setChanged(doc);
            }}><strong>{f.number}</strong> <span>{f.sentence}</span></button></li>
          ))}
        </ul>
      )}
      {changed === doc && <p role="status" className={v.intro}>{t.changed}</p>}
      <h3>{pregledHr.brojke}</h3>
    </section>
  );
}
