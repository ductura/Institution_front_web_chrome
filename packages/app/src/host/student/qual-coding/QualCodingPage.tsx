"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Button, TextArea, TextField } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import study from "../study/study.module.css";
import styles from "./QualCodingPage.module.css";
import { piecesOf } from "./pieces";
import { readMaterial, type OneRead } from "../qual-materials/read";
import { linesOf } from "../qual-materials/model";
import { qualCodingText as t } from "./messages.hr";
import { canNest, checkCode, checkMark, codeTree, countText, orderSegments, wholeParagraph, type CodeError, type MarkError, type Selection } from "./model";
import {
  addCode, addSegment, patchCode, readCodes, readSegments, removeCode, removeSegment,
  type Code, type CodesRead, type SegmentsRead,
} from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type Note = { tone: "status" | "alert"; text: string };

/** The route's page: the material comes from `?gradivo=`; a missing or malformed id is "not chosen", never a call. */
export default function QualCodingRoute({ call = defaultCall }: { call?: () => Api }) {
  const id = useSearchParams().get("gradivo");
  return <QualCodingPage materialId={id !== null && ID.test(id) ? id : null} call={call} />;
}

/**
 * Student: "Kodiranje" (WEB-V18-KODIRANJE-OZNAKE). The student's own codebook (add, rename, order, delete), marking a
 * passage of one material and giving it a code, and reviewing and removing what is marked. Private to the student;
 * another's material, code or passage is "not found". No suggestion of codes and no call to the helper (V18-3).
 * Loading, error and empty are three different states; a note of success follows only the server's answer.
 */
export function QualCodingPage({ materialId, call = defaultCall }: { materialId: string | null; call?: () => Api }) {
  const { base } = useHost();
  const here = appHref(base, materialId === null ? "/student/kodiranje" : `/student/kodiranje?gradivo=${materialId}`);
  const [material, setMaterial] = useState<OneRead | null>(null);
  const [codes, setCodes] = useState<CodesRead | null>(null);
  const [segments, setSegments] = useState<SegmentsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [codeId, setCodeId] = useState("");

  const lost = useCallback((r: { kind: string }) => { if (r.kind === "signedOut") { goToSignIn(here); return true; } return false; }, [here]);

  useEffect(() => {
    if (materialId === null) return;
    let live = true;
    void Promise.all([readMaterial(call(), materialId), readCodes(call()), readSegments(call(), materialId)]).then(([m, c, s]) => {
      if (!live) return;
      if (lost(m) || lost(c) || lost(s)) return;
      setMaterial(m); setCodes(c); setSegments(s);
    });
    return () => { live = false; };
    // `call`, `materialId` and `lost` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, materialId]);

  // After a write both lists are read again while the forms stay locked, so a lost answer cannot be retried
  // before the page knows whether the server kept it.
  async function reconcile() {
    if (materialId === null) return;
    const [c, s] = await Promise.all([readCodes(call()), readSegments(call(), materialId)]);
    if (lost(c) || lost(s)) return;
    setCodes(c); setSegments(s);
  }

  const frame = (children: ReactNode) => (
    <div className={styles.page}>
      <LookPage title={t.title} sub={t.lead} back={{ href: appHref(base, "/student/gradivo-za-kodiranje"), label: t.back }}>{children}</LookPage>
    </div>
  );
  const state = (children: ReactNode) => frame(<div className={look.state}>{children}</div>);

  if (materialId === null) return state(<><p><strong>{t.noMaterial.title}</strong></p><p className={look.quiet}>{t.noMaterial.body}</p></>);
  if (material === null || codes === null || segments === null) return state(<ListSkeleton label={t.loading} />);
  if (material.kind === "notFound" || segments.kind === "notFound") return state(<><p><strong>{t.gone.title}</strong></p><p className={look.quiet}>{t.gone.body}</p></>);
  if (material.kind !== "ok" || codes.kind !== "ok" || segments.kind !== "ok") {
    return state(<LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { setMaterial(null); setCodes(null); setSegments(null); setAttempt((n) => n + 1); } }} />);
  }
  const lines = linesOf(material.material.text);
  const slots: Slots = new Map(codes.codes.map((c, i) => [c.id, i % 6]));
  const shared = { codes: codes.codes, slots, segments: segments.segments, busy, setBusy, call, setNote, lost, reconcile };
  return frame(
    <>
      {note !== null && (note.tone === "alert" ? <p role="alert" className={look.told}>{note.text}</p> : <p role="status" className={look.told}>{note.text}</p>)}
      <div className={styles.split}>
        <Codebook {...shared} codeId={codeId} pick={setCodeId} />
        <div>
          <Marking {...shared} title={material.material.title} materialId={materialId} lines={lines} codeId={codes.codes.some((c) => c.id === codeId) ? codeId : ""} />
          <Segments {...shared} />
        </div>
      </div>
    </>,
  );
}

/** Which of the six colours a code has: by its place in the codebook, so the same everywhere on the page. */
type Slots = ReadonlyMap<string, number>;
type Shared = {
  codes: readonly Code[]; slots: Slots; segments: SegmentsReadOk["segments"];
  busy: boolean; setBusy: (b: boolean) => void; call: () => Api; setNote: (n: Note | null) => void;
  lost: (r: { kind: string }) => boolean; reconcile: () => Promise<void>;
};

function Codebook({ codes, slots, segments, codeId, pick, busy, setBusy, call, setNote, lost, reconcile }: Shared & { codeId: string; pick: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const [error, setError] = useState<{ field: string; error: CodeError } | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string; description: string } | null>(null);
  const [editError, setEditError] = useState<CodeError | null>(null);
  // The new code stays when its form is closed; a changed one must not come back as a new one.
  useUnsentSource((text) => {
    if (editing !== null && (text === editing.name || text === editing.description)) return { fill: false, about: codes.find((c) => c.id === editing.id)?.name };
    return text === draft.name || text === draft.description ? { fill: true } : null;
  });
  const [asking, setAsking] = useState<Code | null>(null);
  // On a phone the codebook is one row with the picked code; this opens it.
  const [open, setOpen] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const rows = codeTree(codes);
  const fieldError = (field: string) => (error?.field === field ? t.errors[error.error] : undefined);

  const failure = (kind: string) =>
    kind === "notFound" ? t.codeGone : kind === "conflict" ? t.codeConflict : kind === "invalid" ? t.codeInvalid : t.codeUnknown;

  async function add(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setNote(null);
    const checked = checkCode(draft, codes);
    if (!checked.ok) { setError({ field: checked.field, error: checked.error }); return; }
    setError(null);
    setBusy(true);
    const outcome = await addCode(call(), checked.value);
    if (lost(outcome)) { setBusy(false); return; }
    if (outcome.kind === "saved") { setNote({ tone: "status", text: t.codeAdded }); setDraft({ name: "", description: "" }); setAdding(false); }
    else setNote({ tone: "alert", text: failure(outcome.kind) });
    await reconcile();
    setBusy(false);
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (busy || editing === null) return;
    setNote(null);
    const checked = checkCode(editing, codes, editing.id);
    if (!checked.ok) { setEditError(checked.error); return; }
    setEditError(null);
    setBusy(true);
    const outcome = await patchCode(call(), editing.id, { name: checked.value.name, description: checked.value.description ?? "" });
    if (lost(outcome)) { setBusy(false); return; }
    if (outcome.kind === "saved") { setNote({ tone: "status", text: t.codeSaved }); setEditing(null); }
    else setNote({ tone: "alert", text: failure(outcome.kind) });
    await reconcile();
    setBusy(false);
  }

  /** Puts a code under another one, or back to the top. Success is said only when the server answers with that parent. */
  async function nest(id: string, parentId: string | null) {
    const code = codes.find((c) => c.id === id);
    if (busy || code === undefined || (code.parentId ?? null) === parentId || (parentId !== null && !canNest(codes, id, parentId))) return;
    setNote(null);
    setBusy(true);
    const outcome = await patchCode(call(), id, { parentId });
    if (lost(outcome)) { setBusy(false); return; }
    if (outcome.kind === "saved" && (outcome.value.parentId ?? null) === parentId) setNote({ tone: "status", text: t.codeNested });
    else setNote({ tone: "alert", text: outcome.kind === "saved" || outcome.kind === "invalid" ? t.codeNotNested : failure(outcome.kind) });
    await reconcile();
    setBusy(false);
  }

  const siblingsOf = (c: Code) => {
    const depth = rows.find((r) => r.code.id === c.id)!.depth;
    return rows.filter((r) => r.depth === depth && (depth === 0 || r.code.parentId === c.parentId)).map((r) => r.code);
  };

  /** The code takes the place of its neighbour among those with the same parent; the codebook is read again and shown as the server keeps it. */
  async function move(code: Code, delta: -1 | 1) {
    const siblings = siblingsOf(code);
    const neighbour = siblings[siblings.findIndex((c) => c.id === code.id) + delta];
    if (busy || neighbour === undefined) return;
    setNote(null);
    setBusy(true);
    const outcome = await patchCode(call(), code.id, { order: neighbour.order });
    if (lost(outcome)) { setBusy(false); return; }
    setNote(outcome.kind === "saved" ? { tone: "status", text: t.codeMoved } : { tone: "alert", text: failure(outcome.kind) });
    await reconcile();
    setBusy(false);
  }

  async function remove(code: Code, confirm: boolean) {
    if (busy) return;
    setBusy(true);
    const outcome = await removeCode(call(), code.id, confirm);
    if (lost(outcome)) { setBusy(false); return; }
    if (outcome.kind === "needsConfirm") { setAsking(code); setBusy(false); return; }
    setAsking(null);
    if (editing?.id === code.id) setEditing(null);
    if (outcome.kind === "removed") setNote({ tone: "status", text: t.codeRemoved });
    else setNote({ tone: "alert", text: outcome.kind === "notFound" ? t.codeGone : t.codeUnknown });
    await reconcile();
    setBusy(false);
  }

  const code = (c: Code) => {
    if (editing?.id === c.id) {
      return (
        <form className={`${study.fields} ${styles.form}`} onSubmit={(event) => void saveEdit(event)} noValidate>
          <TextField autoFocus label={t.codeName} value={editing.name} busy={busy} error={editError === null || editError === "descriptionTooLong" || editError === "descriptionInvalid" ? undefined : t.errors[editError]}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          <TextArea rows={2} label={t.codeDescription} value={editing.description} busy={busy} error={editError === "descriptionTooLong" || editError === "descriptionInvalid" ? t.errors[editError] : undefined}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
          <div className={study.row}><button type="submit" className={look.btn} aria-disabled={busy || undefined}>{t.codeSave}</button><button type="button" className={look.link} disabled={busy} onClick={() => { setEditing(null); setEditError(null); }}>{t.codeCancel}</button></div>
        </form>
      );
    }
    const n = segments.filter((s) => s.codeId === c.id).length;
    const siblings = siblingsOf(c);
    const index = siblings.findIndex((one) => one.id === c.id);
    const parent = codes.find((one) => one.id === c.parentId);
    return (
      <>
        <label className={styles.code} data-slot={slots.get(c.id)}>
          <input type="radio" name="kod" value={c.id} checked={codeId === c.id} disabled={busy} onChange={() => pick(c.id)} />
          <span className={styles.swatch} aria-hidden="true">{ICONS.tick}</span>
          <span><strong>{c.name}</strong>{parent && <span className={look.sr}>{t.codeChildOf.replace("{name}", parent.name)}</span>}{c.description !== "" && <span className={study.fine}>{c.description}</span>}</span>
          {n === 0 ? null : <span className={look.end}><span aria-hidden="true">{n}</span><span className={look.sr}>{countText(n, t.segmentCount)}</span></span>}
        </label>
        <span className={styles.tools}>
          {codes.length < 2 ? null : (
            <div className={styles.parent}>
              <span aria-hidden="true">{t.codeParent}</span>
              <select aria-label={t.codeParentAria.replace("{name}", c.name)} disabled={busy} value={parent?.id ?? ""} onChange={(e) => void nest(c.id, e.target.value === "" ? null : e.target.value)}>
                <option value="">{t.codeParentNone}</option>
                {rows.filter((r) => canNest(codes, c.id, r.code.id)).map((r) => <option key={r.code.id} value={r.code.id}>{r.code.name}</option>)}
              </select>
            </div>
          )}
          <button type="button" className={look.link} disabled={busy} aria-label={t.codeRenameAria.replace("{name}", c.name)} onClick={() => { setEditing({ id: c.id, name: c.name, description: c.description }); setEditError(null); }}>{t.codeRename}</button>
          <details className={styles.more}>
            <summary aria-label={t.codeMore.replace("{name}", c.name)}>⋯</summary>
            <div>
              {index === 0 ? null : <button type="button" className={look.link} disabled={busy} aria-label={t.codeUpAria.replace("{name}", c.name)} onClick={() => void move(c, -1)}>{t.codeUp}</button>}
              {index === siblings.length - 1 ? null : <button type="button" className={look.link} disabled={busy} aria-label={t.codeDownAria.replace("{name}", c.name)} onClick={() => void move(c, 1)}>{t.codeDown}</button>}
              <button type="button" className={look.link} disabled={busy} aria-label={t.codeRemoveAria.replace("{name}", c.name)} onClick={() => void remove(c, false)}>{t.codeRemove}</button>
            </div>
          </details>
        </span>
      </>
    );
  };
  return (
    <section className={`${look.items} ${styles.book}`} aria-label={t.codebookTitle} data-open={open || codes.length === 0 || undefined}>
      <button type="button" className={styles.fold} aria-expanded={open || codes.length === 0} onClick={() => setOpen(!open)}>
        <span>{t.codebookTitle}</span>
        <strong>{codes.find((c) => c.id === codeId)?.name ?? t.codebookPick}</strong>
      </button>
      <div className={styles.body}>
      <div className={styles.head}>
        <h3>{t.codebookTitle}</h3>
        {adding || codes.length === 0 ? null : <button type="button" className={styles.add} onClick={() => { setNote(null); setAdding(true); }}>{ICONS.plus}{t.codeNew}</button>}
      </div>
      {codes.length === 0 ? <div className={styles.none}><p><strong>{t.noCodes.title}</strong></p><p className={study.fine}>{t.noCodes.body}</p></div> : (
        <ol role="radiogroup" aria-label={t.pickCode}>
          {rows.map(({ code: c, depth }) => (
            <li key={c.id} data-testid="code" data-depth={depth} className={styles.item} style={{ paddingLeft: Math.min(depth, 5) * 20 }}
              draggable={!busy && editing?.id !== c.id}
              onDragStart={(e) => { e.dataTransfer?.setData("text/plain", c.id); setDragged(c.id); }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(e) => { if (dragged !== null && canNest(codes, dragged, c.id)) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (dragged !== null) void nest(dragged, c.id); setDragged(null); }}>
              {code(c)}
            </li>
          ))}
        </ol>
      )}
      {dragged !== null && codes.find((c) => c.id === dragged)?.parentId != null ? (
        <p className={`${study.fine} ${styles.top}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void nest(dragged, null); setDragged(null); }}>{t.codeDropTop}</p>
      ) : codes.length < 2 || rows.some((r) => r.depth > 0) ? null : <p className={`${study.fine} ${styles.none} ${styles.pointer}`}>{t.codeTreeHint}</p>}
      {adding || codes.length === 0 ? (
        <form className={`${study.fields} ${styles.form}`} onSubmit={(event) => void add(event)} noValidate>
          {error?.field === "form" && <p role="alert">{t.errors[error.error]}</p>}
          <TextField autoFocus={adding} label={t.codeName} value={draft.name} busy={busy} error={fieldError("name")} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <TextArea rows={2} label={t.codeDescription} value={draft.description} busy={busy} error={fieldError("description")} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          <div className={study.row}>
            <button type="submit" className={look.btn} aria-disabled={busy || undefined} aria-busy={busy || undefined}>{busy ? t.codeAdding : t.codeAdd}</button>
            {codes.length === 0 ? null : <button type="button" className={look.link} disabled={busy} onClick={() => { setAdding(false); setError(null); }}>{t.codeCancel}</button>}
          </div>
        </form>
      ) : null}
      </div>
      <StudentConfirmation
        open={asking !== null} title={t.confirmCodeTitle} dismissible={!busy} onClose={() => setAsking(null)}
        actions={asking === null ? null : (
          <>
            <Button tone="quiet" disabled={busy} onClick={() => setAsking(null)}>{t.confirmNo}</Button>
            <Button tone="danger" busy={busy} onClick={() => void remove(asking, true)}>{busy ? t.removing : t.confirmCodeYes}</Button>
          </>
        )}
      >
        {asking !== null && <p>{t.confirmCodeBody.replace("{name}", asking.name)}</p>}
        {asking !== null && codes.some((c) => c.parentId === asking.id) && <p>{t.confirmCodeChildren}</p>}
      </StudentConfirmation>
    </section>
  );
}

/** The offset of a point of the selection inside its line: what comes before it in the line's text. */
function offsetIn(line: Element, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(line);
  range.setEnd(node, offset);
  return range.toString().length;
}
function lineOf(node: Node | null, root: Element): Element | null {
  const el = node instanceof Element ? node : node?.parentElement ?? null;
  const line = el?.closest("[data-line]") ?? null;
  return line !== null && root.contains(line) ? line : null;
}

function Marking({ title, materialId, lines, codes, slots, segments, codeId, busy, setBusy, call, setNote, lost, reconcile }: Shared & { title: string; materialId: string; lines: readonly string[]; codeId: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [memo, setMemo] = useState("");
  const [noting, setNoting] = useState(false);
  const [error, setError] = useState<MarkError | null>(null);

  /** The selection is read when the button is pressed, and only when it lies inside one line of the text. */
  function selected(): Selection | null {
    const sel = window.getSelection();
    if (root.current === null || sel === null || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    const first = lineOf(range.startContainer, root.current);
    const last = lineOf(range.endContainer, root.current);
    if (first === null || first !== last) return null;
    const paragraph = Number(first.getAttribute("data-line"));
    return { paragraph, start: offsetIn(first, range.startContainer, range.startOffset), end: offsetIn(first, range.endContainer, range.endOffset) };
  }

  async function mark(selection: Selection | null) {
    if (busy) return;
    setNote(null);
    const checked = checkMark(lines, codeId, selection, memo);
    if (!checked.ok) { setError(checked.error); return; }
    setError(null);
    setBusy(true);
    const outcome = await addSegment(call(), materialId, { codeId, anchor: checked.anchor, ...(checked.memo === undefined ? {} : { memo: checked.memo }) });
    if (lost(outcome)) { setBusy(false); return; }
    if (outcome.kind === "saved") { setNote({ tone: "status", text: t.marked }); setMemo(""); setNoting(false); window.getSelection()?.removeAllRanges(); }
    else setNote({ tone: "alert", text: outcome.kind === "invalid" ? t.markInvalid : outcome.kind === "unknown" ? t.markUnknown : t.markConflict });
    await reconcile();
    setBusy(false);
  }

  const picked = codes.find((c) => c.id === codeId);
  const ordered = orderSegments(segments, codes);
  // Each code over a piece adds its own tint and its own line under the words.
  const marked = (text: string, over: readonly string[]): ReactNode => (over.length === 0 ? text
    : <mark data-slot={slots.get(over[0]!)} title={codes.find((c) => c.id === over[0])?.name}>{marked(text, over.slice(1))}</mark>);
  return (
    <section aria-label={t.textTitle}>
      <div className={`${study.sheet} ${styles.sheet}`}>
        <h2>{title}</h2>
        <p className={`${study.fine} ${styles.pointer}`}>{t.textHint}</p>
        <div ref={root} data-testid="material-text" className={styles.text}>
          {lines.map((line, index) => {
            if (line.trim() === "") return null;
            const here = ordered.filter((s) => s.paragraph === index);
            return (
              <div key={index} className={styles.line}>
                <button type="button" disabled={busy} title={t.markWhole} aria-label={t.markWholeAria.replace("{n}", String(index + 1))} onClick={() => void mark(wholeParagraph(lines, index))}>{index + 1}</button>
                <p data-line={index}>{piecesOf(line, here).map((piece, i) => <Fragment key={i}>{marked(piece.text, piece.codes)}</Fragment>)}</p>
                {here.length === 0 ? null : (
                  <ul aria-hidden="true">
                    {[...new Set(here.map((s) => s.codeId))].map((id) => <li key={id} data-slot={slots.get(id)}>{codes.find((c) => c.id === id)?.name ?? t.codeGoneSegment}</li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className={`${study.fields} ${styles.bar}`}>
        <p className={styles.picked} data-slot={picked === undefined ? undefined : slots.get(picked.id)}>{picked === undefined ? t.pickCodeEmpty : picked.name}</p>
        {noting || memo !== ""
          ? <TextArea autoFocus rows={1} label={t.memo} busy={busy} value={memo} error={error === "memoTooLong" || error === "memoInvalid" ? t.errors[error] : undefined} onChange={(e) => setMemo(e.target.value)} />
          : <button type="button" className={styles.memoAdd} onMouseDown={(e) => e.preventDefault()} onClick={() => setNoting(true)}>{t.memoAdd}</button>}
        {/* Pressing the button must not take the selection away. */}
        <button type="button" className={`${look.btn} ${look.main} ${styles.mark}`} aria-disabled={busy || undefined} aria-busy={busy || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => void mark(selected())}>{busy ? t.marking : t.markSelected}</button>
        {error !== null && error !== "memoTooLong" && error !== "memoInvalid" && <p role="alert" className={styles.error}>{t.errors[error]}</p>}
      </div>
    </section>
  );
}

function Segments({ codes, slots, segments, busy, setBusy, call, setNote, lost, reconcile }: Shared) {
  const name = (codeId: string) => codes.find((c) => c.id === codeId)?.name ?? t.codeGoneSegment;
  const ordered = orderSegments(segments, codes);

  async function remove(id: string) {
    if (busy) return;
    setNote(null);
    setBusy(true);
    const outcome = await removeSegment(call(), id);
    if (lost(outcome)) { setBusy(false); return; }
    setNote(outcome.kind === "removed" ? { tone: "status", text: t.segmentRemoved }
      : { tone: "alert", text: outcome.kind === "notFound" ? t.segmentGone : t.segmentRemoveUnknown });
    await reconcile();
    setBusy(false);
  }

  return (
    <section className={styles.segments} aria-label={t.segmentsTitle}>
      <h2>{t.segmentsTitle}</h2>
      {ordered.length === 0 ? <p className={study.fine}>{t.noSegments}</p> : (
        <>
          <p className={study.fine}>{countText(ordered.length, t.segmentCount)}. {t.segmentsOrder}</p>
          <ul>
            {ordered.map((s) => (
              <li key={s.id} data-testid="segment">
                <div><span className={look.course} data-slot={slots.get(s.codeId)}>{name(s.codeId)}</span><small>{t.segmentPlace.replace("{n}", String(s.paragraph + 1))}</small></div>
                <div>
                  <blockquote data-slot={slots.get(s.codeId)}><mark>{s.quote}</mark></blockquote>
                  {s.memo !== null && <p className={study.fine}>{s.memo}</p>}
                </div>
                <button type="button" className={look.link} disabled={busy} aria-label={t.segmentRemoveAria.replace("{quote}", s.quote)} onClick={() => void remove(s.id)}>{t.segmentRemove}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
type SegmentsReadOk = Extract<SegmentsRead, { kind: "ok" }>;
