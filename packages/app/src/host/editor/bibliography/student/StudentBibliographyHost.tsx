"use client";

import { Button, Details, Dialog, Select, TextArea } from "@ductura/ui";
import { TextSelection } from "@tiptap/pm/state";
import { useEffect, useMemo, useRef, useState } from "react";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import { openSourceEdit, requestNewSource } from "../../sources-mention/new-source-request";
import { scanBarcode, type ScanResult } from "@/components/editor/sources/quick-source/barcode";
import {
  bibSources, citePlaces, missingFields, overviewRows, possibleDuplicates, relianceNotes, sourcesByChapter, sourceStats,
  type BibSource, type CitePlace,
} from "./bibliography-model";
import styles from "./StudentBibliography.module.css";
import { footnoteList } from "./footnote-list";
import { planImport } from "./import-refs";
import { citationToCopy, defaultEffectiveStyle, effectiveStyle, styledLiterature, type EffectiveStyle } from "./styled-entries";
import { RecommendedSources } from "../../proof-requests/ProofRequests";
import { RequiredLiterature } from "../../sources-mention/RequiredLiterature";
import { useInstitutionStyle } from "../../citation-styles/use-institution-style";
import { bibliographyStudentHr as t } from "./messages.hr";
import { LiteratureIo } from "../import/LiteratureIo";
import { literatureIoHr } from "../import/messages.hr";
import { readStates, stateCounts, toggleState, writeStates, type SourceState, type SourceStates } from "./source-state";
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
  /** True where the sources list draws its own "Uvezi" (LiteratureList); otherwise the import form stays here (the /rad fallback). */
  importElsewhere?: boolean;
};

const MAX_FILE = 1_000_000;

export function StudentBibliographyHost(props: Props) {
  const [open, setOpen] = useState(false);
  return <Details summary={t.heading} onToggle={(event) => setOpen(event.currentTarget.open)}>
    {open && (props.assignmentId === undefined
      ? <Bibliography {...props} shown={defaultEffectiveStyle()} />
      : <BibliographyLive {...props} assignmentId={props.assignmentId} />)}
  </Details>;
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

function Bibliography({ documentId, editor, proofCounts, assignmentId, courseId, importElsewhere, shown: style }: Props & { shown: EffectiveStyle }) {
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
  const editable = editor.isEditable && !editor.isDestroyed;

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
    let n = -1;
    let at = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name !== "citation") return at < 0;
      n += 1;
      if (n === place.index) at = pos;
      return false;
    });
    if (at < 0) return setMessage(t.jumpFailed);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(at))).scrollIntoView());
    editor.commands.focus();
    setMessage("");
  };
  const next = (key: string, list: readonly CitePlace[]) => {
    const i = cursor.current.get(key) ?? 0;
    cursor.current.set(key, (i + 1) % Math.max(1, list.length));
    jump(list[i % Math.max(1, list.length)]);
  };

  // WEB-LIT-UVOZ: the file import (with a preview) and the export, through the server's list of the assignment.
  const fileIo = assignmentId === undefined ? null
    : <Details summary={literatureIoHr.heading}><LiteratureIo assignmentId={assignmentId} editable={editable} /></Details>;

  if (sources.length === 0) return <div className={styles.content}>
    <p role="status">{t.empty}</p>
    {!importElsewhere && <Details summary={t.importTitle}><ImportRefs editor={editor} sources={sources} editable={editable} /></Details>}
    {fileIo}
    <Unavailable assignmentId={assignmentId} courseId={courseId} />
  </div>;

  const cited = stats.filter((s) => s.places.length > 0).length;
  return <div className={styles.content}>
    <p>{proofCounts ? t.summary(sources.length, cited, stats.filter((s) => s.proofs > 0).length) : t.summaryNoProofs(sources.length, cited)}</p>
    <p><small>{t.stateDevice}</small></p>
    {counts.any && <div className={styles.row} role="group" aria-label={t.stateLabel}>
      {(["all", "get", "unread"] as const).map((f) =>
        <Button key={f} tone="quiet" aria-pressed={filter === f} onClick={() => setFilter(f)}>
          {f === "all" ? t.filterAll : f === "get" ? t.filterGet(counts.get) : t.filterUnread(counts.unread)}
        </Button>)}
    </div>}

    {reliance.map((r) => <section key={r.chapter} className={styles.card} aria-label={t.relianceTitle}>
      <strong>{t.relianceTitle}</strong>
      <p>{t.reliance(r.count, r.total, r.source.label)}</p>
      <Button tone="quiet" onClick={() => next(`rel:${r.chapter}`, places.filter((p) => p.chapter === r.chapter && p.sourceId === r.source.id))}>
        {t.relianceShow}
      </Button>
    </section>)}

    {gaps.length > 0 && <Details summary={t.planGaps(gaps.reduce((n, g) => n + g.sources.length, 0))}>
      <ul className={styles.list} data-plan-gaps="">
        {gaps.map((g) => <li key={g.chapter.id} className={styles.item}>
          <strong>{t.planChapter(g.chapter.number, g.chapter.title)}</strong>
          <small>{g.sources.map((s) => s.label).join("; ")}</small>
        </li>)}
      </ul>
    </Details>}

    <ul className={styles.list}>
      {shown.map((s) => <li key={s.id} className={styles.item}>
        <strong>{s.label}</strong>
        <span>{s.title}</span>
        <small>{s.places.length ? t.cited(s.places.length) : t.notCited}</small>
        <div className={styles.row} role="group" aria-label={`${t.stateLabel}: ${s.label}`}>
          {([["get", t.stateGet], ["have", t.stateHave], ["read", t.stateRead]] as const).map(([v, label]) =>
            <Button key={v} tone="quiet" aria-pressed={states[s.id] === v} disabled={!editable}
              onClick={() => setState(s.id, v)}>{label}</Button>)}
          <Button tone="quiet" onClick={() => void copyCite(citationToCopy(json, style.style, s.id), setMessage)}>{t.copyCite}</Button>
        </div>
        {s.places.length > 0 && <Where places={s.places} onJump={jump} onNext={() => next(s.id, s.places)} />}
        {s.places.length === 0 && <label className={styles.row}>
          <input type="checkbox" checked={keep[s.id] === true} disabled={!editable} onChange={() => flipKeep(s.id)} />
          <span>{t.keepConsulted}</span>
        </label>}
        {planHeads.length > 0 && <PlanRow source={s} plan={plan} chapters={planHeads} editable={editable} onFlip={flipPlan} />}
      </li>)}
    </ul>
    {planHeads.length > 0 && <p><small>{t.planDevice}</small></p>}
    {consultedList.length > 0 && <section aria-label={t.consultedHeading}>
      <h3>{t.consultedHeading}</h3>
      <ul className={styles.list} data-consulted="">
        {consultedList.map((s) => <li key={s.id} className={styles.item}><strong>{s.label}</strong><span>{s.title}</span></li>)}
      </ul>
      <p><small>{t.keepDevice}</small></p>
    </section>}

    {chapters.length > 0 && <Details summary={t.byChapter}>
      <ul className={styles.list} data-sources-by-chapter>
        {chapters.map((c) => <li key={c.id} className={styles.item}>
          <strong>{c.number ? `${c.number} ${c.title}` : c.title}</strong>
          <small>{c.labels.length ? c.labels.join(", ") : t.byChapterNone}</small>
        </li>)}
      </ul>
      <p><small>{t.byChapterNote}</small></p>
    </Details>}

    {(incomplete.length > 0 || doubles.length > 0) && <Details summary={t.incomplete(incomplete.length + doubles.length)}>
      <ul className={styles.list}>
        {incomplete.map(({ s, missing }) => <li key={`m${s.id}`} className={styles.item}>
          <strong>{s.label}</strong><small>{t.missing(missing.join(", "))}</small>
          {editable && <Button tone="quiet" aria-label={`${t.complete}: ${s.label}`} onClick={() => openSourceEdit(s.id)}>{t.complete}</Button>}</li>)}
        {doubles.map(({ source, of }) => <li key={`d${source.id}`} className={styles.item}>
          <strong>{t.duplicate}</strong><small>{source.label}. {t.duplicateOf(of.label)}</small></li>)}
      </ul>
    </Details>}

    <Button tone="quiet" onClick={() => setOverviewOpen(true)}>{t.overview}</Button>
    <Overview open={overviewOpen} onClose={() => setOverviewOpen(false)} stats={stats} showProofs={Boolean(proofCounts)} />
    {!importElsewhere && <Details summary={t.importTitle}><ImportRefs editor={editor} sources={sources} editable={editable} /></Details>}
    {fileIo}
    <StyledView json={json} sources={sources} shown={style} />
    <Unavailable assignmentId={assignmentId} courseId={courseId} />
    <p role="status">{message}</p>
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
    {places.length > 3 && <Button tone="quiet" onClick={onNext}>{t.more(places.length - 3)}</Button>}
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
    {planned.map((c) => <Button key={c.id} tone="quiet" aria-pressed="true" disabled={!editable}
      aria-label={t.planRemove(c.number, source.label)} onClick={() => onFlip(source.id, c.id)}>{t.planChip(c.number)}</Button>)}
    {planned.length === 0 && (!editable || free.length === 0) && <small>{t.planNone}</small>}
    {editable && free.length > 0 && <Select label={t.planAdd} placeholder={t.planPick} value=""
      options={free.map((c) => ({ value: c.id, label: t.planChapter(c.number, c.title) }))}
      onChange={(event) => { const id = event.currentTarget.value; if (id) onFlip(source.id, id); }} />}
  </div>;
}

function Overview({ open, onClose, stats, showProofs }: { open: boolean; onClose: () => void; stats: ReturnType<typeof sourceStats>; showProofs: boolean }) {
  const rows = overviewRows(stats);
  return <Dialog open={open} title={t.overview} onClose={onClose} actions={<Button onClick={onClose}>{t.overviewClose}</Button>}>
    <p>{showProofs ? t.summary(rows.length, rows.filter((r) => r.cites > 0).length, rows.filter((r) => r.proofs > 0).length) : t.summaryNoProofs(rows.length, rows.filter((r) => r.cites > 0).length)}</p>
    <table className={styles.table}>
      <thead><tr><th scope="col">{t.colSource}</th><th scope="col">{t.colKind}</th><th scope="col">{t.colCites}</th>
        {showProofs && <th scope="col">{t.colProofs}</th>}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.label}</th><td>{r.kind}</td>
        <td>{r.cites || t.consulted}</td>{showProofs && <td>{r.proofs}</td>}</tr>)}</tbody>
    </table>
    <p><small>{t.overviewUnavailable}</small></p>
  </Dialog>;
}

type StyledProps = { json: Parameters<typeof styledLiterature>[0]; sources: readonly BibSource[] };

/** Without an assignment there is no institution style to read: the default FPZG style, no request (see StudentBibliographyHost). */
function StyledView({ json, sources, shown }: StyledProps & { shown: EffectiveStyle }) {
  const out = useMemo(() => styledLiterature(json, shown.style), [json, shown.style]);
  const label = (id: string) => sources.find((s) => s.id === id)?.label ?? id;
  const notes = useMemo(() => (shown.footnote ? footnoteList(json, shown.style) : null), [json, shown.footnote, shown.style]);
  return <Details summary={t.styledTitle}>
    <div className={styles.content}>
      {shown.label && <p><strong>{shown.label}</strong></p>}
      {shown.note && <p role="status"><small>{shown.note}</small></p>}
      <p><small>{t.styledReadOnly}</small></p>
      {out.entries.length === 0 ? <p>{t.styledNone}</p> : <ol className={styles.list}>
        {out.entries.map((e) => <li key={e.sourceId} className={styles.item}>{e.text}</li>)}
      </ol>}
      {notes && <Details summary={t.notesTitle}>
        {notes.kind === "unavailable" ? <p role="status"><small>{t.notesUnavailable}</small></p> : <>
          <p><small>{t.notesReadOnly}</small></p>
          {notes.notes.length === 0 ? <p>{t.notesNone}</p> : <ol className={styles.list}>
            {notes.notes.map((n) => <li key={n.number} value={n.number} className={styles.item}>{n.text}</li>)}
          </ol>}
        </>}
      </Details>}
      {out.unformatted.length > 0 && <p><small>{t.styledUnformatted(out.unformatted.map(label).join("; "))}</small></p>}
      {out.orphanCitations > 0 && <p><small>{t.styledOrphans(out.orphanCitations)}</small></p>}
      {out.citations.length > 0 && <Details summary={`${t.styledInText} (${out.citations.length})`}>
        <ul className={styles.list}>
          {out.citations.map((c) => <li key={c.index}>{c.text} <small>{label(c.sourceId)}</small></li>)}
        </ul>
      </Details>}
    </div>
  </Details>;
}

export function Unavailable({ assignmentId, courseId }: { assignmentId: string | undefined; courseId: string | null | undefined }) {
  return <Details summary={t.notYet}>
    {assignmentId === undefined
      ? <p><b>{t.recommended}.</b> {t.recommendedUnavailable}</p>
      : <RecommendedSources assignmentId={assignmentId} />}
    {typeof courseId === "string" && courseId !== ""
      ? <RequiredLiterature courseId={courseId} />
      : <p><b>{t.mandatory}.</b> {t.mandatoryUnavailable}</p>}
  </Details>;
}

/** The import form; the "Uvezi" button above the list opens it in a dialog (prototype impOpen). */
export function ImportRefs({ editor, sources, editable }: { editor: Editor; sources: readonly BibSource[]; editable: boolean }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [scan, setScan] = useState<ScanResult | "busy" | null>(null);
  const supported = !editor.isDestroyed && Array.isArray(editor.state.doc.attrs.sources);

  const run = () => {
    if (editor.isDestroyed || !editor.isEditable || !supported) return;
    const plan = planImport(text, sources.map((s) => s.raw), () => crypto.randomUUID(), new Date().toISOString().slice(0, 10));
    if (plan.kind === "none") return setResult(t.importNone);
    if (plan.added.length > 0) {
      const all = [...(editor.state.doc.attrs.sources as unknown[]), ...plan.added];
      editor.view.dispatch(editor.state.tr.setDocAttribute("sources", all));
    }
    setResult(t.imported(plan.added.length, plan.skippedDuplicates) + (plan.incomplete ? t.importedIncomplete(plan.incomplete) : ""));
    if (plan.added.length > 0) setText("");
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE) return setResult(t.importTooLarge);
    try { setText(await file.text()); setResult(""); } catch { setResult(t.importFileFailed); }
  };
  const scanFile = async (file: File | undefined) => {
    if (!file) return;
    setScan("busy");
    const result = await scanBarcode(file);
    // ED-CIJELI (C-44, prototype sources2.js): a read ISBN goes into the quick source's identifier field.
    setScan(result.kind === "isbn" && editable && requestNewSource(document, result.isbn) ? { kind: "isbn", isbn: result.isbn, filled: true } : result);
  };

  return <>
    {!supported ? <p>{t.importUnavailable}</p> : !editable ? <p>{t.importReadOnly}</p> : <div className={styles.content}>
      <p>{t.importIntro}</p>
      <TextArea label={t.importText} value={text} rows={6} onChange={(e) => { setText(e.currentTarget.value); setResult(""); }} />
      <label className={styles.file}>{t.importFile}
        <input type="file" accept=".bib,.ris,.txt" onChange={(e) => void readFile(e.currentTarget.files?.[0])} /></label>
      <Button disabled={text.trim() === ""} onClick={run}>{t.importRun}</Button>
      <p role="status">{result}</p>
      <label className={styles.file}>{t.scan}
        <input type="file" accept="image/*" capture="environment" onChange={(e) => void scanFile(e.currentTarget.files?.[0])} /></label>
      <p role="status">{scan === "busy" ? t.scanBusy : scan === null ? "" : scan.kind === "isbn" ? (scan.filled ? t.scanFilled(scan.isbn) : t.scanFound(scan.isbn))
        : scan.kind === "unsupported" ? t.scanUnsupported : scan.kind === "none" ? t.scanNone : t.scanFailed}</p>
    </div>}
  </>;
}
