"use client";

import { useMemo, useRef } from "react";

import type { ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { HOME_STEPS, useHomeTools } from "./home-tools";
import { pregledHr as t } from "./messages.hr";
import { chapterAt, chapterScope, WHOLE, type PregledScope } from "./pregled-model";
import { useSettledValue } from "./use-settled-value";

/** The views the first screen of Pregled opens. */
export type HomeRowId = "ponavljanja" | "dosljednost" | "brojke" | "navodi" | "nacrt" | "savovi" | "pojmovnik";

/** The prototype's `.r2tool` row: the state circle, the title with its note, the count at the right. */
export function HomeRow({ id, n, note, onOpen }: { id: HomeRowId; n: number | null; note?: string; onOpen: (id: HomeRowId) => void }) {
  return (
    <li>
      <button type="button" data-home-tool={id} data-bare="" className="r2tool" onClick={() => onOpen(id)}>
        <span className={`s ${n ? "warn" : n === 0 ? "ok" : "dot"}`} aria-hidden="true">{n ? "!" : n === 0 ? "✓" : ""}</span>
        <span className="r2tl"><b>{t[id]}</b>{note ? <small>{note}</small> : null}</span>
        <i>{n ? n : n === 0 ? t.homeOkState : ""}</i>
      </button>
    </li>
  );
}

/** The scope of the place `from` points to in `doc`: its chapter, or the whole work. */
function scopeAt(doc: ReviewDoc, from: number, wholeWork: boolean): PregledScope {
  const here = wholeWork ? -1 : chapterAt(doc, from);
  return here < 0 ? WHOLE : chapterScope(here);
}

/** The tools of the first screen in step order, as they stand before a read. */
const TOOL_IDS = HOME_STEPS.map(([id]) => id).filter((id, i, all) => all.indexOf(id) === i);

/**
 * "Ima posla" and "U redu" of the first screen of Pregled: the tools that found something, with the count, and the ones
 * that found nothing, folded away.
 *
 * PERF-7-ISPRAVAK: the counts read the work once it rests (PERF-4), one step per task (PERF-7), and the chapter they
 * count is looked up in that same rested text, with the cursor of that text. Counts of another chapter or another work
 * are never shown: while the place differs from the last read, the rows stand without counts and say they are being
 * read again. While the student types in the same place, the last counts stay (no flicker), marked busy until the read
 * of the newest text is done; "nothing to look at" and ✓ come only from a finished read.
 */
export function HomeTools({ doc, from, wholeWork, documentId, restMs, onOpen }: { doc: ReviewDoc; from: number; wholeWork: boolean; documentId: string; restMs: number; onOpen: (id: HomeRowId) => void }) {
  // The text rests together with its work: a new object only when the text or the work changes.
  const placed = useMemo(() => ({ doc, documentId }), [doc, documentId]);
  const settled = useSettledValue(placed, restMs);
  const fresh = Object.is(settled, placed);
  // The cursor as it stood in the rested text: the last one seen while the text was rested, so a move without an edit
  // is counted where it went.
  const restedFrom = useRef(from);
  if (fresh) restedFrom.current = from;
  const live = scopeAt(doc, from, wholeWork);
  const counted = fresh ? live : scopeAt(settled.doc, restedFrom.current, wholeWork);
  const read = useHomeTools(HOME_STEPS, settled.doc, counted, settled.documentId);
  const elsewhere = read.scope !== live || read.owner !== documentId;
  const busy = !fresh || read.reading;
  if (elsewhere) {
    return (
      <div data-home-tools="" aria-busy="true">
        <h3>{t.homeWork}</h3>
        <p role="status">{t.homeUpdating}</p>
        <ul>{TOOL_IDS.map((id) => <HomeRow key={id} id={id} n={null} onOpen={onOpen} />)}</ul>
      </div>
    );
  }
  const found = read.rows.filter(([, n]) => n > 0);
  const clear = read.rows.filter(([, n]) => n === 0);
  return (
    <div data-home-tools="" aria-busy={busy}>
      <h3>{t.homeWork}</h3>
      {found.length === 0 ? <p>{t.homeNone}</p> : <ul>{found.map(([id, n]) => <HomeRow key={id} id={id} n={n} onOpen={onOpen} />)}</ul>}
      {clear.length > 0 && <details><summary>{t.homeOk(clear.length)}</summary><ul>{clear.map(([id, n]) => <HomeRow key={id} id={id} n={n} onOpen={onOpen} />)}</ul></details>}
    </div>
  );
}
