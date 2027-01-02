"use client";
import {SourceRecords} from "../SourceRecords";
import { isEditorV5 } from "../../../../../../editor-core/src/editor/extensions-v5";

import { Button, Dialog, FileInput, Select, TextArea } from "@ductura/ui";
import { TextSelection } from "@tiptap/pm/state";
import { showCitation } from "@/components/editor/citations/show-citation";
import { cellOf, citedOn, type CellPlace } from "@/domain/citation/cited-on";
import { useLayoutEffect, useEffect, useId, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import type { OglGlyph } from "@/components/editor/ogl-dialog/glyphs";
import { useLocalIsolatedEditIfAny, useLocalDocumentId, type useLocalEditor } from "@/components/editor/LocalDocument";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import { editableOrHeld } from "@/components/editor/isolated-edit";
import { OglEmpty, OglIcon, OglInfoBox, OglNote, OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { openSourceEdit, requestNewSource } from "../../sources-mention/new-source-request";
import { scanBarcode, type ScanResult } from "@/components/editor/sources/quick-source/barcode";
import {
  bibSources, citePlaces, missingFields, overviewRows, possibleDuplicates, relianceNotes, sourcesByChapter, sourceStats, typeName,
  type BibSource, type CitePlace,
} from "./bibliography-model";
import styles from "./StudentBibliography.module.css";
import { footnoteList } from "./footnote-list";
import { bibliographyText } from "./pasted-list";
import { PastedList } from "./PastedList";
import { dashRepeatedAuthors } from "./repeated-author";
import { localReferences, planImport } from "./import-refs";
import { citationToCopy, defaultEffectiveStyle, entryOfSource, effectiveStyle, styledLiterature, type EffectiveStyle } from "./styled-entries";
import { RecommendedSources } from "../../proof-requests/ProofRequests";
import { RequiredLiterature } from "../../sources-mention/RequiredLiterature";
import { useInstitutionStyle } from "../../citation-styles/use-institution-style";
import { bibliographyStudentHr as t } from "./messages.hr";
import { ExistenceCheck } from "../existence/ExistenceCheck";
import { existenceHr } from "../existence/messages.hr";
import { ClaimEvidence } from "../../claim-source/ClaimEvidence";
import { claimEvidenceHr } from "../../claim-source/messages.hr";
import { PhotoNotes } from "./PhotoNotes";
import { photoNotesHr } from "./photo-messages.hr";
import { LiteratureIo } from "../import/LiteratureIo";
import { literatureIoHr } from "../import/messages.hr";
import { readStates, stateCounts, toggleState, writeStates, type SourceState, type SourceStates } from "./source-state";
import { HeldRecords } from "./HeldRecords";
import { MergeDouble } from "./MergeDouble";
import { mergeAtPoint } from "./merge-point";
import { addHeld, readHeld, writeHeld, type HeldRecord } from "./source-held";
import { consulted, readKeep, toggleKeep, writeKeep, type SourceKeep } from "./source-keep";
import { planChapters, planGaps, plannedChapters, readPlan, togglePlan, writePlan, type PlanChapter, type SourcePlan } from "./source-plan";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;
type Props = {
  documentId: string;
  editor: Editor;
  /** Number of proofs per source, when the proofs are known; the column is hidden otherwise. */
  proofCounts?: ReadonlyMap<string, number>;
  /** The assignment of the work: needed to read the style of the institution; without it the FPZG style is shown. */
  assignmentId?: string;
  /** The course of the assignment, for the required literature; null/absent when unknown (then it is said to be unavailable). */
  courseId?: string | null;
  /**
   * ED-OGL-7: drawn inside the sample's "Uskladi literaturu" window (sample tools.js `bibliography`, opened from the
   * sources list, which also draws "Uvezi"): the sample's note, one box per source and its footer, then our own state of
   * the literature as folded sample rows. Called when the window closes. Without it (the sources list's own inline
   * literature) only our state of the literature is drawn.
   */
  inWindow?: { onClose: () => void };
};

const MAX_FILE = 1_000_000;

export function StudentBibliographyHost(props: Props) {
  return props.assignmentId === undefined
    ? <Bibliography {...props} shown={defaultEffectiveStyle()} />
    : <BibliographyLive {...props} assignmentId={props.assignmentId} />;
}

/** A folded part of the window as a sample row (`.entry`: icon, title and small text, chevron), opening in place. */
function Fold({ icon, title, small, children, ...rest }: {
  icon: OglGlyph; title: string; small?: string; children: ReactNode;
} & Omit<HTMLAttributes<HTMLDetailsElement>, "title" | "className">) {
  return <details className={styles.fold} {...rest}>
    <summary className={o.entry}><OglIcon name={icon} /><span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      <OglIcon name="ChevronRight" size={15} /></summary>
    <div className={styles.foldBody}>{children}</div>
  </details>;
}

/**
 * The sample's window (`note` + `infoBox(type, refText)` per source + footer): the list on the sheet builds itself here, so
 * the button does the sample's last step only: it closes the window and shows "Literatura" on the sheet.
 */
const capital = (text: string) => text.charAt(0).toLocaleUpperCase("hr") + text.slice(1);

export function SampleSync({ json, sources, style, cited, onClose }: {
  json: Parameters<typeof styledLiterature>[0]; sources: readonly BibSource[]; style: EffectiveStyle;
  cited: ReadonlySet<string>; onClose: () => void;
}) {
  const text = useMemo(() => new Map(sources.map((s) => [s.id, entryOfSource(json, style.style, s.id)])), [json, sources, style.style]);
  const show = () => {
    onClose();
    // After the window has closed and given focus back, so that does not scroll the sheet away again.
    window.setTimeout(() => {
      const list = document.querySelector<HTMLElement>("[data-sheet-bibliography]");
      list?.scrollIntoView({ block: "start" });
      list?.focus({ preventScroll: true });
    }, 0);
  };
  return <>
    <OglNote>{t.syncNote}</OglNote>
    {sources.map((s) => <OglInfoBox key={s.id} title={capital(typeName(s.type))}>
      {text.get(s.id) ?? s.label}{!cited.has(s.id) && <> <small>{t.syncUncited}</small></>}
    </OglInfoBox>)}
    <footer className={o.foot}>
      <button type="button" className={o.quiet} onClick={onClose}>{t.importCancel}</button>
      <button type="button" className={o.primary} onClick={show}><OglIcon name="Check" />{t.syncShow}</button>
    </footer>
  </>;
}

/** Reads the institution's style once, for both the styled list and "Kopiraj navod". */
function BibliographyLive(props: Props & { assignmentId: string }) {
  const read = useInstitutionStyle(props.assignmentId);
  return <Bibliography {...props} shown={effectiveStyle(read)} />;
}

/** ED-106 (prototype copyCite): copies the in-text citation; a blocked clipboard says so, as the prototype. */
async function copyCite(text: string | null, say: (m: string) => void) {
  if (text === null) return say(t.copyCiteNone);
  try {
    await navigator.clipboard.writeText(text);
    say(t.copyCiteDone);
  } catch {
    say(t.copyCiteBlocked);
  }
}

function Bibliography({ documentId, editor, proofCounts, assignmentId, courseId, inWindow, shown: style }: Props & { shown: EffectiveStyle }) {
  // The work is read again once typing pauses, not per letter: toJSON of a long work is slow (PERF-11).
  const doc = useSettledDoc(editor);
  const json = useMemo(() => (doc ? doc.toJSON() : null), [doc]);
  const sources = useMemo(() => bibSources(json), [json]);
  const places = useMemo(() => citePlaces(json), [json]);
  const stats = useMemo(() => sourceStats(sources, places, proofCounts ?? new Map()), [sources, places, proofCounts]);
  const reliance = useMemo(() => relianceNotes(sources, places), [sources, places]);
  const incomplete = useMemo(() => sources.map((s) => ({ s, missing: missingFields(s.raw) })).filter((x) => x.missing.length > 0), [sources]);
  const doubles = useMemo(() => possibleDuplicates(sources), [sources]);
  const chapters = useMemo(() => sourcesByChapter(json), [json]);

  const [states, setStates] = useState<SourceStates>(() => readStates(documentId));
  const [filter, setFilter] = useState<"all" | "get" | "unread">("all");
  const [message, setMessage] = useState("");
  const [overviewOpen, setOverviewOpen] = useState(false);
  const cursor = useRef(new Map<string, number>());
  // A held operation is not a closed work; each action still asks editor.isEditable.
  const editable = editableOrHeld(editor) && !editor.isDestroyed;

  useEffect(() => setStates(readStates(documentId)), [documentId]);

  const planHeads = useMemo(() => planChapters(json), [json]);
  const [plan, setPlan] = useState<SourcePlan>(() => readPlan(documentId));
  useEffect(() => setPlan(readPlan(documentId)), [documentId]);
  const gaps = useMemo(() => planGaps(plan, planHeads, sources), [plan, planHeads, sources]);
  const flipPlan = (sourceId: string, chapterId: string) => {
    const result = togglePlan(plan, sourceId, chapterId);
    setPlan(result);
    writePlan(documentId, result);
  };

  // ED-CIJELI (C-49, prototype srcKeep): uncited sources kept as consulted literature, on this device.
  const [keep, setKeep] = useState<SourceKeep>(() => readKeep(documentId));
  useEffect(() => setKeep(readKeep(documentId)), [documentId]);
  const flipKeep = (id: string) => { const result = toggleKeep(keep, id); setKeep(result); writeKeep(documentId, result); };
  const consultedList = useMemo(() => consulted(stats, keep), [stats, keep]);

  const [held, setHeld] = useState<readonly HeldRecord[]>(() => readHeld(documentId));
  useEffect(() => setHeld(readHeld(documentId)), [documentId]);
  const [hadHeld] = useState(held.length > 0);
  const status = useRef<HTMLParagraphElement>(null);
  // OC-349: the work right after a join; one undo takes the join back only while nothing else has changed. Typing
  // that was deleted again leaves the same work with a newer undo step, so only a returned source counts.
  const [joined, setJoined] = useState<{ doc: typeof editor.state.doc; dropId: string } | null>(null);
  const undoJoin = () => {
    const undone = !editor.isDestroyed && joined !== null && editor.state.doc.eq(joined.doc) && editor.commands.undo();
    const back = undone && (editor.state.doc.attrs.sources as { id?: unknown }[]).some((s) => s?.id === joined.dropId);
    if (undone && !back) editor.commands.redo();
    setMessage(back ? t.mergeUndone : t.mergeUndoLate);
    setJoined(null);
    status.current?.focus();
  };
  // ED-POB-28: what this device knows about the joined source goes to the one that stays. The old entry is left, so
  // that undo, which brings the source back, finds it.
  const merged = (keepId: string, dropId: string) => {
    if (states[keepId] === undefined && states[dropId] !== undefined) setState(keepId, states[dropId]);
    if (keep[dropId] && !keep[keepId]) flipKeep(keepId);
    if (plan[dropId]) {
      const result = { ...plan, [keepId]: [...new Set([...(plan[keepId] ?? []), ...plan[dropId]])] };
      setPlan(result);
      writePlan(documentId, result);
    }
    setJoined({ doc: editor.state.doc, dropId });
    setMessage(t.mergeDone);
    status.current?.focus();
  };

  const counts = stateCounts(sources.map((s) => s.id), states);
  const shown = stats.filter((s) => filter === "all" || (filter === "get" ? states[s.id] === "get"
    : states[s.id] !== undefined && states[s.id] !== "read"));

  const setState = (id: string, next: SourceState) => {
    const result = toggleState(states, id, next);
    setStates(result);
    writeStates(documentId, result);
  };

  const jump = (place: CitePlace | undefined) => {
    if (!place || editor.isDestroyed) return setMessage(t.jumpFailed);
    const at: { pos: number; cell: CellPlace | undefined }[] = [];
    editor.state.doc.descendants((node, pos) => {
      at.push(...citedOn(node).map((cited) => ({ pos, cell: cellOf(cited) })));
      return at.length <= place.index;
    });
    const found = at[place.index];
    if (!found) return setMessage(t.jumpFailed);
    showCitation(editor, found.pos, found.cell);
    setMessage("");
  };
  const next = (key: string, list: readonly CitePlace[]) => {
    const i = cursor.current.get(key) ?? 0;
    cursor.current.set(key, (i + 1) % Math.max(1, list.length));
    jump(list[i % Math.max(1, list.length)]);
  };

  // WEB-LIT-UVOZ: the file import with a preview, and the export, through the server's list of the assignment.
  // Keyed: it stays open when the first source turns the empty window into the list.
  const fileIo = assignmentId === undefined ? null
    : <Fold key="literature-io" icon="FileText" title={literatureIoHr.heading}><SourceRecords key={assignmentId} assignmentId={assignmentId} editable={editable} work={isEditorV5(editor) ? editor : undefined}/><LiteratureIo assignmentId={assignmentId} editable={editable} /></Fold>;

  // Stays after the last record is settled, so its message is read.
  const heldList = (hadHeld || held.length > 0) && <Fold icon="TriangleAlert" title={t.heldTitle(held.length)}>
    <HeldRecords documentId={documentId} editor={editor} sources={sources} editable={editable} held={held} onChange={setHeld} />
  </Fold>;

  if (sources.length === 0) return <div className={styles.content}>
    <OglEmpty><p role="status">{t.empty}</p></OglEmpty>
    {heldList}
    {fileIo}
    <Unavailable assignmentId={assignmentId} courseId={courseId} />
  </div>;

  const cited = stats.filter((s) => s.places.length > 0).length;
  return <div className={styles.content}>
    {inWindow && <SampleSync json={json} sources={sources} style={style} onClose={inWindow.onClose}
      cited={new Set(stats.filter((s) => s.places.length > 0).map((s) => s.id))} />}
    <h3 className={o.group}>{t.heading}</h3>
    <p className={o.note}>{proofCounts ? t.summary(sources.length, cited, stats.filter((s) => s.proofs > 0).length) : t.summaryNoProofs(sources.length, cited)}</p>
    <p className={o.note}>{t.stateDevice}</p>
    {counts.any && <div className={styles.row} role="group" aria-label={t.stateLabel}>
      {(["all", "get", "unread"] as const).map((f) =>
        <button key={f} type="button" className={filter === f ? o.soft : o.quiet} aria-pressed={filter === f} onClick={() => setFilter(f)}>
          {f === "all" ? t.filterAll : f === "get" ? t.filterGet(counts.get) : t.filterUnread(counts.unread)}
        </button>)}
    </div>}

    {reliance.map((r) => <section key={r.chapter} className={o.infoBox} aria-label={t.relianceTitle}>
      <b>{t.relianceTitle}</b>
      <p>{t.reliance(r.count, r.total, r.source.label)}</p>
      <button type="button" className={o.quiet} onClick={() => next(`rel:${r.chapter}`, places.filter((p) => p.chapter === r.chapter && p.sourceId === r.source.id))}>
        {t.relianceShow}
      </button>
    </section>)}

    {/* It asks the server, so a text on this device does not have it. */}
    {inWindow && assignmentId !== undefined && <Fold icon="FileCheck2" title={existenceHr.title} small={existenceHr.small}><ExistenceCheck sources={sources} places={places} onJump={jump} /></Fold>}
    {inWindow && assignmentId !== undefined && <Fold icon="ListChecks" title={claimEvidenceHr.title} small={claimEvidenceHr.small}>
      <ClaimEvidence key={`${documentId}:${assignmentId}`} documentId={documentId} assignmentId={assignmentId} sources={sources} places={places} onJump={jump} /></Fold>}
    {inWindow && <Fold icon="FileCheck2" title={photoNotesHr.title} small={photoNotesHr.small}><PhotoNotes key={documentId} documentId={documentId} /></Fold>}

    {gaps.length > 0 && <Fold icon="ListChecks" title={t.planGaps(gaps.reduce((n, g) => n + g.sources.length, 0))}>
      <ul className={styles.list} data-plan-gaps="">
        {gaps.map((g) => <li key={g.chapter.id} className={styles.item}>
          <strong>{t.planChapter(g.chapter.number, g.chapter.title)}</strong>
          <small>{g.sources.map((s) => s.label).join("; ")}</small>
        </li>)}
      </ul>
    </Fold>}

    <ul className={styles.list}>
      {shown.map((s) => <li key={s.id} className={styles.item}>
        <strong>{s.label}</strong>
        <span>{s.title}</span>
        <small>{s.places.length ? t.cited(s.places.length) : t.notCited}</small>
        <div className={styles.row} role="group" aria-label={`${t.stateLabel}: ${s.label}`}>
          {([["get", t.stateGet], ["have", t.stateHave], ["read", t.stateRead]] as const).map(([v, label]) =>
            <button key={v} type="button" className={states[s.id] === v ? o.soft : o.quiet} aria-pressed={states[s.id] === v} disabled={!editable}
              onClick={() => setState(s.id, v)}>{label}</button>)}
          <button type="button" className={o.quiet} onClick={() => void copyCite(citationToCopy(json, style.style, s.id), setMessage)}><OglIcon name="Copy" />{t.copyCite}</button>
        </div>
        {s.places.length > 0 && <Where places={s.places} onJump={jump} onNext={() => next(s.id, s.places)} />}
        {s.places.length === 0 && <label className={styles.row}>
          <input type="checkbox" checked={keep[s.id] === true} disabled={!editable} onChange={() => flipKeep(s.id)} />
          <span>{t.keepConsulted}</span>
        </label>}
        {planHeads.length > 0 && <PlanRow source={s} plan={plan} chapters={planHeads} editable={editable} onFlip={flipPlan} />}
      </li>)}
    </ul>
    {planHeads.length > 0 && <p className={o.note}>{t.planDevice}</p>}
    {consultedList.length > 0 && <section aria-label={t.consultedHeading}>
      <h3 className={o.group}>{t.consultedHeading}</h3>
      <ul className={styles.list} data-consulted="">
        {consultedList.map((s) => <li key={s.id} className={styles.item}><strong>{s.label}</strong><span>{s.title}</span></li>)}
      </ul>
      <p className={o.note}>{t.keepDevice}</p>
    </section>}

    {chapters.length > 0 && <Fold icon="FileText" title={t.byChapter} small={t.byChapterNote}>
      <ul className={styles.list} data-sources-by-chapter>
        {chapters.map((c) => <li key={c.id} className={styles.item}>
          <strong>{c.number ? `${c.number} ${c.title}` : c.title}</strong>
          <small>{c.labels.length ? c.labels.join(", ") : t.byChapterNone}</small>
        </li>)}
      </ul>
    </Fold>}

    {heldList}

    {(incomplete.length > 0 || doubles.length > 0) && <Fold icon="TriangleAlert" title={t.incomplete(incomplete.length + doubles.length)}>
      <ul className={styles.list}>
        {incomplete.map(({ s, missing }) => <li key={`m${s.id}`} className={styles.item}>
          <strong>{s.label}</strong><small>{t.missing(missing.join(", "))}</small>
          {editable && <button type="button" className={o.quiet} aria-label={`${t.complete}: ${s.label}`} onClick={() => openSourceEdit(s.id)}><OglIcon name="PenLine" />{t.complete}</button>}</li>)}
        {doubles.map(({ source, of }) => <li key={`d${source.id}`} className={styles.item}>
          <strong>{t.duplicate}</strong>
          <MergeDouble documentId={documentId} assignmentId={assignmentId} editor={editor} first={of} second={source} editable={editable} onMerged={merged} /></li>)}
      </ul>
    </Fold>}

    <div className={styles.row}><button type="button" className={o.soft} onClick={() => setOverviewOpen(true)}><OglIcon name="Eye" />{t.overview}</button></div>
    <Overview open={overviewOpen} onClose={() => setOverviewOpen(false)} stats={stats} showProofs={Boolean(proofCounts)} />
    {fileIo}
    <StyledView json={json} sources={sources} shown={style} />
    <Unavailable assignmentId={assignmentId} courseId={courseId} />
    <p ref={status} tabIndex={-1} role="status">{message}</p>
    {editable && joined !== null && editor.state.doc.eq(joined.doc) && <div className={styles.row}>
      <button type="button" className={o.quiet} onClick={undoJoin}><OglIcon name="Undo2" />{t.mergeUndo}</button></div>}
  </div>;
}

function Where({ places, onJump, onNext }: { places: readonly CitePlace[]; onJump: (p: CitePlace) => void; onNext: () => void }) {
  return <div className={styles.where}>
    <small>{t.where(places.length)}</small>
    <ul className={styles.list}>
      {places.slice(0, 3).map((p) => <li key={p.index}>
        <button type="button" className={styles.place} onClick={() => onJump(p)}>
          <b>{p.chapter ? t.chapter(p.chapter) : t.noChapter}</b> {p.sentence}
        </button>
      </li>)}
    </ul>
    {places.length > 3 && <button type="button" className={o.quiet} onClick={onNext}>{t.more(places.length - 3)}</button>}
  </div>;
}

/** ED-117: the chapters a source is planned for, each removed with its chip, and the other chapters to add. */
export function PlanRow({ source, plan, chapters, editable, onFlip }: {
  source: BibSource; plan: SourcePlan; chapters: readonly PlanChapter[]; editable: boolean; onFlip: (sourceId: string, chapterId: string) => void;
}) {
  const planned = plannedChapters(plan, source.id, chapters);
  const free = chapters.filter((c) => !planned.includes(c));
  return <div className={styles.row} role="group" aria-label={`${t.planTitle}: ${source.label}`} data-plan={source.id}>
    <small>{t.planTitle}</small>
    {planned.map((c) => <button key={c.id} type="button" className={o.soft} aria-pressed="true" disabled={!editable}
      aria-label={t.planRemove(c.number, source.label)} onClick={() => onFlip(source.id, c.id)}>{t.planChip(c.number)}</button>)}
    {planned.length === 0 && (!editable || free.length === 0) && <small>{t.planNone}</small>}
    {editable && free.length > 0 && <Select label={t.planAdd} placeholder={t.planPick} value=""
      options={free.map((c) => ({ value: c.id, label: t.planChapter(c.number, c.title) }))}
      onChange={(event) => { const id = event.currentTarget.value; if (id) onFlip(source.id, id); }} />}
  </div>;
}

function Overview({ open, onClose, stats, showProofs }: { open: boolean; onClose: () => void; stats: ReturnType<typeof sourceStats>; showProofs: boolean }) {
  const rows = overviewRows(stats);
  return <Dialog open={open} sheet title={t.overview} onClose={onClose} >
    <OglScope />
    <p className={o.note}>{showProofs ? t.summary(rows.length, rows.filter((r) => r.cites > 0).length, rows.filter((r) => r.proofs > 0).length) : t.summaryNoProofs(rows.length, rows.filter((r) => r.cites > 0).length)}</p>
    <table className={styles.table}>
      <thead><tr><th scope="col">{t.colSource}</th><th scope="col">{t.colKind}</th><th scope="col">{t.colCites}</th>
        {showProofs && <th scope="col">{t.colProofs}</th>}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.label}</th><td>{r.kind}</td>
        <td>{r.cites || t.consulted}</td>{showProofs && <td>{r.proofs}</td>}</tr>)}</tbody>
    </table>
    <p className={o.note}>{t.overviewUnavailable}</p>
    <footer className={o.foot}><button type="button" className={o.primary} onClick={onClose}>{t.overviewClose}</button></footer>
  </Dialog>;
}

type StyledProps = { json: Parameters<typeof styledLiterature>[0]; sources: readonly BibSource[] };

/** Without an assignment there is no institution style to read: the default FPZG style, no request (see StudentBibliographyHost). */
function StyledView({ json, sources, shown }: StyledProps & { shown: EffectiveStyle }) {
  const out = useMemo(() => styledLiterature(json, shown.style), [json, shown.style]);
  const label = (id: string) => sources.find((s) => s.id === id)?.label ?? id;
  const [dash, setDash] = useState(false);
  const dashed = useMemo(() => (shown.id === "chicago" && !shown.footnote ? dashRepeatedAuthors(json, out) : null), [json, out, shown.id, shown.footnote]);
  const entries = dash && dashed ? dashed : out.entries;
  const canDash = dashed?.some((e, i) => e.text !== out.entries[i]!.text) ?? false;
  const notes = useMemo(() => (shown.footnote ? footnoteList(json, shown.style) : null), [json, shown.footnote, shown.style]);
  return <Fold icon="FileText" title={t.styledTitle} small={t.styledReadOnly}>
    <div className={styles.content}>
      {out.basic ? <p>Osnovni prikaz izvora bez oblikovanja odabranim stilom.</p> : shown.label && <p><strong>{shown.label}</strong></p>}
      {shown.note && <p role="status"><small>{shown.note}</small></p>}
      {out.entries.length === 0 ? <p>{t.styledNone}</p> : <ol className={styles.list}>
        {entries.map((e) => <li key={e.sourceId} className={styles.item}>{e.text}</li>)}
      </ol>}
      {canDash && <div>
        <label className={styles.row}><input type="checkbox" checked={dash} onChange={(e) => setDash(e.target.checked)} />{t.dashRepeated}</label>
        <p><small>{t.dashNote}</small></p>
      </div>}
      {notes && <Fold icon="FileText" title={t.notesTitle}>
        {notes.kind === "unavailable" ? <p role="status"><small>{t.notesUnavailable}</small></p> : <>
          <p><small>{t.notesReadOnly}</small></p>
          {notes.notes.length === 0 ? <p>{t.notesNone}</p> : <ol className={styles.list}>
            {notes.notes.map((n) => <li key={n.number} value={n.number} className={styles.item}>{n.text}</li>)}
          </ol>}
        </>}
      </Fold>}
      {out.unformatted.length > 0 && <p><small>{t.styledUnformatted(out.unformatted.map(label).join("; "))}</small></p>}
      {out.orphanCitations > 0 && <p><small>{t.styledOrphans(out.orphanCitations)}</small></p>}
      {out.citations.length > 0 && <Fold icon="Copy" title={`${t.styledInText} (${out.citations.length})`}>
        <ul className={styles.list}>
          {out.citations.map((c) => <li key={c.index}>{c.text} <small>{label(c.sourceId)}</small></li>)}
        </ul>
      </Fold>}
    </div>
  </Fold>;
}

export function Unavailable({ assignmentId, courseId }: { assignmentId: string | undefined; courseId: string | null | undefined }) {
  return <Fold icon="Info" title={t.notYet}>
    {assignmentId === undefined
      ? <p><b>{t.recommended}.</b> {t.recommendedUnavailable}</p>
      : <RecommendedSources assignmentId={assignmentId} />}
    {typeof courseId === "string" && courseId !== ""
      ? <RequiredLiterature courseId={courseId} />
      : <p><b>{t.mandatory}.</b> {t.mandatoryUnavailable}</p>}
  </Fold>;
}

/** The import form; the "Uvezi" button above the list opens it in a dialog (prototype impOpen). */
export function ImportRefs({ editor, sources, editable, onSettled }: {
  editor: Editor; sources: readonly BibSource[]; editable: boolean; onSettled?: () => void;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const ids = useId();
  const [scan, setScan] = useState<ScanResult | "busy" | null>(null);
  const reading = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const [listMode, setListMode] = useState(false);
  const [fileRows, setFileRows] = useState<ReturnType<typeof localReferences> | null>(null);
  const clearFile = () => {
    reading.current++;
    if (input.current) input.current.value = "";
    setFileRows(null);
    setText("");
    setResult("");
  };
  const supported = !editor.isDestroyed && Array.isArray(editor.state.doc.attrs.sources);

  const takeBibliography = () => {
    if (text || editor.isDestroyed || !editor.isEditable) return;
    const list = bibliographyText(editor.state.doc, MAX_FILE);
    if (!list) return setResult(t.chooseBibliography);
    setText(list);
    setResult("");
  };

  // The dialog has DOM focus; the editor still holds the student's selection.
  // Read only that range, never the clipboard or an unselected document.
  const takeSelection = () => {
    if (text || editor.isDestroyed || !editor.isEditable) return;
    const { doc, selection } = editor.state;
    if (!(selection instanceof TextSelection) || selection.empty) return setResult(t.chooseSelection);
    const { from, to } = selection;
    if (to - from > MAX_FILE) return setResult(t.selectionTooLarge);
    let embedded = false;
    doc.nodesBetween(from, to, (node) => {
      if (!node.isText && node.isAtom) embedded = true;
      return !embedded;
    });
    if (embedded) return setResult(t.selectionObjects);
    const selected = doc.textBetween(from, to, "\n");
    if (!selected.trim()) return setResult(t.chooseSelection);
    setText(selected);
    setResult("");
  };
  const documentId = useLocalDocumentId();
  const [held, setHeld] = useState<readonly HeldRecord[]>(() => readHeld(documentId));

  const isolated = useLocalIsolatedEditIfAny();
  const pending = useRef<symbol | null>(null);
  useLayoutEffect(() => () => { pending.current = null; }, [editor, documentId, held]);

  const run = async () => {
    if (pending.current || editor.isDestroyed || !editor.isEditable || !supported) return;
    const plan = planImport(text, editor.state.doc.attrs.sources as Record<string, unknown>[], () => crypto.randomUUID(), new Date().toISOString().slice(0, 10));
    if (plan.kind === "none") return setResult(t.importNone);
    const sameRecords = () => !plan.held.length || JSON.stringify(held) === JSON.stringify(readHeld(documentId));
    if (!sameRecords()) return setResult(t.importRefused);
    // The sheet stays held until mergeAtPoint returns, so success is said only after it: then typing is kept.
    let report = "";
    let reported = 0;
    const finish = () => {
      const waiting = addHeld(held, plan.held);
      const stored = plan.held.length === 0 || writeHeld(documentId, waiting);
      setHeld(waiting);
      if (plan.added.length > 0) clearFile();
      report = t.imported(plan.added.length, plan.skippedDuplicates - plan.held.filter((h) => h.of).length)
        + (plan.held.length ? t.importedIncomplete(plan.held.length) : "") + (stored ? "" : t.heldNotStored);
      reported = reading.current;
      return true;
    };
    if (!plan.added.length) { finish(); return setResult(report); }
    const all = [...(editor.state.doc.attrs.sources as unknown[]), ...plan.added];
    const tr = editor.state.tr.setDocAttribute("sources", all);
    const request = Symbol();
    pending.current = request;
    const generation = reading.current;
    const current = () => pending.current === request && reading.current === generation;
    try {
      const applied = await mergeAtPoint(editor, documentId, isolated, tr, current, () => {
        const saved = editor.state.doc.attrs.sources;
        const savedIds = new Set(Array.isArray(saved) ? saved.map((source) => source.id) : []);
        return plan.added.every(source => savedIds.has(source.id)) && finish();
      }, sameRecords, "import");
      // A file chosen meanwhile has its own messages.
      if (applied && reading.current === reported) setResult(report);
      if (!applied && current()) setResult(t.importRefused);
    } finally {
      if (pending.current === request) pending.current = null;
      onSettled?.();
    }
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return clearFile();
    const mine = ++reading.current;
    setText("");
    setFileRows(null);
    setResult("");
    if (file.size > MAX_FILE) return setResult(t.importTooLarge);
    try {
      const raw = await file.text();
      if (mine !== reading.current) return;
      // BibTeX and RIS stay editable in the original text box.
      if (!["<", "{", "["].includes(raw.trimStart().charAt(0))) return setText(raw);
      const records = localReferences(raw);
      if (!records.length) return setResult(t.importNone);
      setFileRows(records);
      setText(raw);
    } catch {
      if (mine === reading.current) setResult(t.importFileFailed);
    }
  };
  const scanFile = async (file: File | undefined) => {
    if (!file) return;
    setScan("busy");
    const result = await scanBarcode(file);
    // ED-CIJELI (C-44, prototype sources2.js): a read ISBN goes into the quick source's identifier field.
    setScan(result.kind === "isbn" && editable && requestNewSource(document, result.isbn) ? { kind: "isbn", isbn: result.isbn, filled: true } : result);
  };

  return <>
    {!supported ? <p>{t.importUnavailable}</p> : !editable && <p>{t.importReadOnly}</p>}
    {/* A checkpoint temporarily locks editing. Preserve the pending decision without exposing any controls. */}
    {supported && <div hidden={!editable} inert={!editable}><div className={styles.content}>
      {!fileRows && <Button tone="quiet" onClick={() => {
        reading.current++;
        if (input.current) input.current.value = "";
        setListMode(!listMode);
        setResult("");
      }}>{listMode ? t.backToFile : t.plainList}</Button>}
      <p>{listMode ? t.listHelp : t.importIntro}</p>
      {listMode && !text && <>
        <Button tone="quiet" onClick={takeSelection}>{t.takeSelection}</Button>
        <Button tone="quiet" onClick={takeBibliography}>{t.takeBibliography}</Button>
      </>}
      {!fileRows && <TextArea label={t.importText} value={text} rows={4} onChange={(e) => {
        reading.current++;
        if (input.current) input.current.value = "";
        setText(e.currentTarget.value);
        setResult("");
      }} />}
      {listMode ? <PastedList editor={editor} text={text} limit={MAX_FILE} /> : <>
      <div className={styles.file}><label htmlFor={`${ids}-list`}>{t.importFile}</label>
        <FileInput ref={input} id={`${ids}-list`} accept=".bib,.ris,.txt,.xml,.json" onChange={(e) => void readFile(e.currentTarget.files?.[0])} /></div>
      {fileRows && <div className={styles.fileSummary}>
        <strong role="status">{t.importCount(fileRows.length)}</strong>
        <ol>{fileRows.slice(0, 5).map((record, i) => <li key={i}>
          <span>{record.title || literatureIoHr.noTitle}</span>
          <small>{record.authors.map((a) => a.kind === "person" ? [a.given, a.family].filter(Boolean).join(" ") : a.name).join("; ") || literatureIoHr.noAuthor}, {record.year ?? literatureIoHr.noYear}</small>
        </li>)}</ol>
        {fileRows.length > 5 && <small>{t.importMore(fileRows.length - 5)}</small>}
        <Button tone="ghost" onClick={clearFile}>{t.importClear}</Button>
      </div>}
      {(fileRows ? fileRows.some(row => row.type === "article") : text.trim() !== "") && <p>{literatureIoHr.articleCheck}</p>}
      <Button disabled={text.trim() === ""} onClick={() => void run()}>{t.importRun}</Button>
      </>}
      <p role="status">{result}</p>
      <HeldRecords documentId={documentId} editor={editor} sources={sources} editable={editable} held={held} onChange={setHeld} />
      <div className={styles.file}><label htmlFor={`${ids}-scan`}>{t.scan}</label>
        <FileInput id={`${ids}-scan`} accept="image/*" capture="environment" onChange={(e) => void scanFile(e.currentTarget.files?.[0])} /></div>
      <p role="status">{scan === "busy" ? t.scanBusy : scan === null ? "" : scan.kind === "isbn" ? (scan.filled ? t.scanFilled(scan.isbn) : t.scanFound(scan.isbn))
        : scan.kind === "unsupported" ? t.scanUnsupported : scan.kind === "none" ? t.scanNone : t.scanFailed}</p>
    </div></div>}
  </>;
}
