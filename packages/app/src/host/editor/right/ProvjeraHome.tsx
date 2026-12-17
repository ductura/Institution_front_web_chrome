"use client";

// STUD-5: the top of the first screen of Pregled as the student package's "Provjera" panel (faculties.js `checkPane`):
// the title with the cap icon, the "Za pregled N" card and rows with a state circle, a title, a grey subtitle and a
// chevron. Every row reads what the sub views read and opens the view that holds the detail. Nothing is edited here.
import { useMemo } from "react";

import { requestDialog, useDialogOffered } from "@/components/editor/commands/dialog-request";
import { InfoBox, TitleRow } from "../../../../../../src/components/editor/panels/parts";
import type { ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { wordRangeHr } from "../../../../../../src/lib/i18n/length-line";
import { holePositions } from "../praznine/holes";
import { provjeraHr as p, thousands } from "./messages.hr";
import { scopeAndWholeCounts, rangeStanding, WHOLE } from "./pregled-model";
import styles from "./ProvjeraHome.module.css";
import { useSettledValue } from "./use-settled-value";

export type ProvjeraTarget = "nacrt" | "provjere" | "navodi";
/** Destinations outside the review panel, routed by PregledGroup. */
export type ProvjeraGroup = "work" | "rehearsal" | "pageFormat";
type State = true | false | null;
type Row = { id: string; title: string; text: string; ok: State; open: ProvjeraTarget | ProvjeraGroup };
type Range = { readonly min: number | null; readonly max: number | null } | null;

/** Chapters with no text of their own (a heading straight followed by another heading, or by the end). */
export function emptyChapters(doc: ReviewDoc): string[] {
  return doc.chapters.filter((chapter) => {
    for (let i = chapter.block + 1; i < doc.blocks.length; i++) {
      const block = doc.blocks[i]!;
      if (block.kind === "heading") return true;
      if (block.text.trim() !== "" || block.figure !== undefined) return false;
    }
    return true;
  }).map((chapter) => `${chapter.number} ${chapter.title}`.trim());
}

/** The rows of the panel for one read of the work; `holes` is the number of places left to fill in. */
export function provjeraRows(doc: ReviewDoc, holes: number, wordRange: Range): Row[] {
  const { whole } = scopeAndWholeCounts(doc, WHOLE);
  const empty = emptyChapters(doc);
  const standing = rangeStanding(whole.words, wordRange);
  const target = wordRange === null ? null : wordRangeHr(wordRange);
  return [
    { id: "poglavlja", title: p.chapters, open: "nacrt",
      ok: doc.chapters.length === 0 ? null : empty.length === 0,
      text: doc.chapters.length === 0 ? p.chaptersNone : empty.length === 0 ? p.chaptersOk : p.chaptersEmpty(empty.slice(0, 4).join(", "), empty.length) },
    { id: "opseg", title: p.range, open: "provjere",
      ok: standing === null ? null : standing === "within",
      text: `${p.rangeWords(thousands(whole.words), whole.words)}${target === null ? "" : `, ${target}`}` },
    { id: "izvori", title: p.sources, open: "navodi",
      ok: whole.citations > 0 ? true : null,
      text: whole.citations === 0 ? p.sourcesNone : p.sourcesCited(thousands(whole.citations), whole.citations) },
    { id: "praznine", title: p.holes, open: "provjere",
      ok: holes === 0,
      text: holes === 0 ? p.holesNone : p.holesSome(holes) },
    { id: "mentor", title: p.mentor, open: "work", ok: null, text: p.mentorText },
    { id: "oblik-stranice", title: p.page, open: "pageFormat", ok: null, text: p.pageText },
  ];
}

const Chevron = () => <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>;
const Cap = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
  </svg>
);
const Mark = ({ ok }: { ok: State }) => (
  <svg aria-hidden="true" className={styles.state} data-state={ok === null ? "info" : ok ? "ok" : "open"} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {ok === null ? <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>
      : ok ? <><circle cx="12" cy="12" r="9" /><path d="m8.5 12.3 2.4 2.4 4.6-4.9" /></>
        : <circle cx="12" cy="12" r="9" strokeDasharray="2.6 3.2" />}
  </svg>
);

const NoteInfo = () => (
  <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
);

const Clipboard = () => (
  <svg aria-hidden="true" className={styles.state} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect width="8" height="4" x="8" y="2" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 14 2 2 4-4" />
  </svg>
);

export function ProvjeraHome({ doc, pmDoc, wordRange, restMs, onOpen, onOpenGroup }: { doc: ReviewDoc; pmDoc: Parameters<typeof holePositions>[0]; wordRange: Range; restMs: number; onOpen: (view: ProvjeraTarget) => void; onOpenGroup?: (id: ProvjeraGroup) => void }) {
  const lekta = useDialogOffered("lekta");
  const settled = useSettledValue(doc, restMs);
  const holes = useMemo(() => holeCount(pmDoc), [pmDoc]);
  const rows = useMemo(() => provjeraRows(settled, holes, wordRange), [settled, holes, wordRange]);
  const open = rows.filter((row) => row.ok === false).length;
  return (
    <div className={styles.root} data-provjera="">
      {/* ED-OGL-5: the sample's title row and infoBox (panels/parts). */}
      <TitleRow title={p.title}>{lekta
        ? <button type="button" className={styles.cap} data-bare="" aria-haspopup="dialog" onClick={() => requestDialog("lekta")}><Cap /> Lekta</button>
        : <span title={p.rules} className={styles.cap}><Cap /></span>}</TitleRow>
      <InfoBox title={open > 0 ? p.toReview(open) : p.nothingOpen} data-provjera-count={open}><p>{p.cardText}</p></InfoBox>
      <ul className={styles.list}>
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" data-bare="" data-provjera-row={row.id} data-ok={row.ok === null ? "info" : String(row.ok)} className={styles.row} onClick={() => (row.open === "work" || row.open === "pageFormat" || row.open === "rehearsal" ? onOpenGroup?.(row.open) : onOpen(row.open))}>
              <Mark ok={row.ok} />
              <span className={styles.text}><b>{row.title}</b><small>{row.text}</small></span>
              <Chevron />
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.note} data-provjera-note=""><NoteInfo />{p.note}</p>
      <button type="button" data-bare="" data-provjera-row="rehearsal" className={styles.row} onClick={() => onOpenGroup?.("rehearsal")}>
        <Clipboard />
        <span className={styles.text}><b>{p.rehearsal}</b></span>
      </button>
    </div>
  );
}

/** The holes the work still has, read from the open editor's document. */
export const holeCount = (doc: Parameters<typeof holePositions>[0]): number => holePositions(doc).length;
