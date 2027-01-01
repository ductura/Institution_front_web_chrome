"use client";

// STUD-5: the top of the first screen of Pregled as the student package's "Provjera" panel (faculties.js `checkPane`):
// the title with the cap icon, the "Za pregled N" card and rows with a state circle, a title, a grey subtitle and a
// chevron. Every row reads what the sub views read and opens the view that holds the detail; the places marked [?] or
// [izvor] lead to the next one in the text. Nothing is edited here.
import { useMemo } from "react";

import { useLocalEditorIfAny } from "@/components/editor/LocalDocument";
import { useEditorRead } from "@/components/editor/use-editor-read";
import { requestDialog, useDialogOffered } from "@/components/editor/commands/dialog-request";
import { Entry, IconButton, InfoBox, Note, QuietButton, Row, TitleRow } from "../../../../../../src/components/editor/panels/parts";
import type { ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { wordRangeHr } from "../../../../../../src/lib/i18n/length-line";
import type { CoreRules } from "../lekta-core/types";
import { onlyChapterKey } from "../left/only-chapter";
import { visibleHolesHr } from "../praznine/visible-holes.hr";
import { visibleHoleScope } from "./jump";
import { holePositions } from "../praznine/holes";
import { provjeraHr as p, thousands } from "./messages.hr";
import { scopeAndWholeCounts, rangeStanding, WHOLE } from "./pregled-model";
import { useRulesWhileWriting } from "../rules/requirements-check/use-rules-while-writing";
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

// Scope changes can be metadata-only. Cursor changes alone must not trigger a new scan.
type ScopeState = Parameters<typeof visibleHoleScope>[0];
const sameScope = (a: ScopeState | null, b: ScopeState | null) =>
  a === b || (!!a && !!b && a.doc === b.doc && onlyChapterKey(a) === onlyChapterKey(b));

/**
 * The sample's `checkPane` (faculties.js): titleRow with Lekta and the rules icon, infoBox, one `entry` per check with the
 * state glyph (CircleCheck, Info, CircleDashed), `note`, then `row('rehearsal', 'ClipboardCheck', ...)`. Same parts as the
 * other sample panels (panels/parts); the caller wraps this in `data-ogl`.
 */
export function ProvjeraHome({ doc, pmDoc, wordRange, restMs, onOpen, onOpenGroup, onNextHole, personal = false, rules = null }: { doc: ReviewDoc; pmDoc: Parameters<typeof holePositions>[0]; wordRange: Range; restMs: number; onOpen: (view: ProvjeraTarget) => void; onOpenGroup?: (id: ProvjeraGroup) => void; onNextHole: () => void; personal?: boolean; rules?: CoreRules | null }) {
  const lekta = useDialogOffered("lekta");
  const rulesOffered = useDialogOffered("rules");
  const settled = useSettledValue(doc, restMs);
  const editor = useLocalEditorIfAny();
  // The rules pass waits for the same pause in typing as the other rows.
  const settledPm = useSettledValue(pmDoc, restMs);
  const deviations = useRulesWhileWriting(settledPm, rulesOffered ? rules : null);
  const state = useEditorRead<ScopeState | null>(editor, (view) => onlyChapterKey(view.state) === null ? null : view.state, null, sameScope);
  const visible = useMemo(() => {
    if (!state || state.doc !== pmDoc) return null;
    const scope = visibleHoleScope(state);
    return scope === null ? null : holePositions(pmDoc, scope).length;
  }, [state, pmDoc]);
  // The overall verdict and the other rows still describe the entire work.
  const holes = useMemo(() => holeCount(pmDoc), [pmDoc]);
  const rows = useMemo(() => provjeraRows(settled, holes, wordRange).filter((row) => !personal || row.id !== "mentor"), [settled, holes, wordRange, personal]);
  const open = rows.filter((row) => row.ok === false).length;
  // What still waits comes first; the order within each part stays.
  const ordered = [...rows.filter((row) => row.ok === false), ...rows.filter((row) => row.ok !== false)];
  return (
    <div data-provjera="">
      <TitleRow title={open > 0 ? p.left(open) : p.title}>
        {lekta && <QuietButton aria-haspopup="dialog" onClick={() => requestDialog("lekta")}>Lekta</QuietButton>}
        {rulesOffered && <IconButton icon="GraduationCap" label={p.rules} onClick={() => requestDialog("rules")} />}
      </TitleRow>
      <InfoBox title={open > 0 ? "" : p.nothingOpen} data-provjera-count={open}>{p.cardText}</InfoBox>
      {ordered.map((row) => (
        <Entry key={row.id} icon={row.ok === null ? "Info" : row.ok ? "CircleCheck" : "CircleDashed"} title={row.title}
          hint={row.id === "praznine" && holes > 0 && visible !== null ? visibleHolesHr(visible, holes) : row.text}
          data-provjera-row={row.id} data-ok={row.ok === null ? "info" : String(row.ok)}
          onClick={() => (row.id === "praznine" && row.ok === false && visible !== 0 ? onNextHole() : row.open === "work" || row.open === "pageFormat" || row.open === "rehearsal" ? onOpenGroup?.(row.open) : onOpen(row.open))} />
      ))}
      {deviations !== null && (
        <Entry icon={deviations === 0 ? "CircleCheck" : "Info"} title={p.facultyRules}
          hint={deviations === 0 ? p.facultyRulesOk : p.facultyRulesOff(deviations)}
          data-provjera-row="pravila" data-ok={deviations === 0 ? "true" : "info"}
          onClick={() => requestDialog("rules")} />
      )}
      <Note>{p.note}</Note>
      {!personal && <Row icon="ClipboardCheck" title={p.rehearsal} onClick={() => onOpenGroup?.("rehearsal")} />}
    </div>
  );
}

/** The holes the work still has, read from the open editor's document. */
export const holeCount = (doc: Parameters<typeof holePositions>[0]): number => holePositions(doc).length;
