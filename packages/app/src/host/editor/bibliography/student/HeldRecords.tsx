"use client";

import type { Transaction } from "@tiptap/pm/state";
import { SourceForm, type SourceDraft } from "@ductura/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocalIsolatedEditIfAny, type useLocalEditor } from "@/components/editor/LocalDocument";
import { oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { addSourceTransaction, editSourceTransaction, sourceDraftOf } from "../../sources-mention/mention-model";
import { bibSources, bibSourceLabel, missingFields, type BibSource } from "./bibliography-model";
import { compareSources, findTwin, known } from "./duplicates";
import { toDocumentSource } from "./import-refs";
import { bibliographyStudentHr as t } from "./messages.hr";
import { mergeAtPoint } from "./merge-point";
import { readHeld, writeHeld, type HeldRecord } from "./source-held";
import styles from "./StudentBibliography.module.css";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;
const SHOWN = 50;
const today = () => new Date().toISOString().slice(0, 10);

const candidates = (sources: readonly BibSource[]) => sources.map((s) => known(s.raw));

function currentTwin({ record, of, doiMatch }: HeldRecord, pool: ReturnType<typeof candidates>) {
  // The stored id alone cannot establish identity. Prefer the DOI in the live document.
  if (!doiMatch) return findTwin(record, pool);
  return findTwin(record, pool.map((candidate) => {
    const { raw, doi } = candidate;
    return !doi && raw.id === of && raw.type === doiMatch.type && raw.title === doiMatch.title && raw.year === doiMatch.year
      ? known(raw, record) : candidate;
  }));
}

/** What the form starts from: everything the file gave, so nothing is typed twice. */
function draftOf({ record }: HeldRecord): SourceDraft {
  const { doi: _doi, ...rest } = record;
  return { ...rest, type: record.type === "unsupported" ? "book" : record.type, title: record.title ?? "", accessed: today() } as unknown as SourceDraft;
}

/** ED-POB-28: the report of an import, a row per record that did not become a source, with its reason and the way out. */
export function HeldRecords({ documentId, editor, sources, editable, held, onChange }: {
  documentId: string; editor: Editor; sources: readonly BibSource[]; editable: boolean;
  held: readonly HeldRecord[]; onChange: (held: readonly HeldRecord[]) => void;
}) {
  const [open, setOpen] = useState<HeldRecord | null>(null);
  const [message, setMessage] = useState("");
  const isolated = useLocalIsolatedEditIfAny();
  const pending = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    setMessage("");
    return () => { pending.current = null; };
  }, [documentId, editor]);
  useLayoutEffect(() => {
    setMessage(value => value === t.mergeSaving || value === t.heldSaving ? "" : value);
    return () => { pending.current = null; };
  }, [held]);
  // A settled row is gone with its button: the keyboard goes on from the head of the list, or from the message.
  const heading = useRef<HTMLHeadingElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current || !editable) return;
    settled.current = false;
    (heading.current ?? empty.current)?.focus();
  }, [held, editable]);
  const pool = useMemo(() => candidates(sources), [sources]);

  const sameRecords = () => JSON.stringify(held) === JSON.stringify(readHeld(documentId));
  const canEdit = () => !editor.isDestroyed && editor.isEditable && sameRecords();
  const settle = (item: HeldRecord, text: string, removal = false, say: (text: string) => void = setMessage) => {
    const rest = held.filter((other) => other !== item);
    const saved = sameRecords() && writeHeld(documentId, rest);
    if (!saved && removal) { setMessage(t.heldFailed); return false; }
    // A confirmed change to the work must not be offered twice if this device refuses the list update.
    setOpen(null);
    say(saved ? text : text + t.heldUpdateFailed);
    settled.current = true;
    onChange(rest);
    return true;
  };
  const remove = (item: HeldRecord) => {
    if (pending.current) return;
    if (!canEdit()) return setMessage(t.heldFailed);
    settle(item, t.heldRemoved(name(item)), true);
  };
  const apply = async (tr: Transaction, kind: "merge" | "import", confirm: (say: (text: string) => void) => boolean) => {
    const request = Symbol();
    pending.current = request;
    setMessage(kind === "merge" ? t.mergeSaving : t.heldSaving);
    const wanted = () => pending.current === request;
    try {
      // Success is said only once the sheet is given back, so what is typed next is kept.
      let report = "";
      const applied = await mergeAtPoint(editor, documentId, isolated, tr, wanted,
        () => confirm((text) => { report = text; }), sameRecords, kind);
      if (applied) setMessage(report);
      else if (wanted()) setMessage(t.heldFailed);
    } finally {
      if (wanted()) pending.current = null;
    }
  };
  const stored = () => editor.state.doc.attrs.sources as unknown;
  const add = (item: HeldRecord, draft: SourceDraft) => {
    if (pending.current) return;
    if (!canEdit()) return setMessage(t.heldFailed);
    const id = crypto.randomUUID();
    const tr = addSourceTransaction(editor.state, draft, id);
    if (tr === "limit") return setMessage(t.heldFull);
    return apply(tr, "import", (say) => !!sourceDraftOf(stored(), id) && settle(item, t.heldAdded(name(item)), false, say));
  };
  const merge = (item: HeldRecord, shown: BibSource["raw"]) => {
    if (pending.current) return;
    if (!canEdit()) return setMessage(t.heldFailed);
    const current = currentTwin(item, candidates(bibSources({ attrs: editor.state.doc.attrs })));
    if (!current || JSON.stringify(current) !== JSON.stringify(shown)) return setMessage(t.heldFailed);
    const id = String(current.id);
    const now = sourceDraftOf(stored(), id);
    if (!now) return setMessage(t.heldFailed);
    const { gains } = compareSources(now, item.record);
    const tr = editSourceTransaction(editor.state, id, { ...now, ...gains } as SourceDraft);
    if (!tr) return setMessage(t.heldFailed);
    return apply(tr, "merge", (say) => compareSources(sourceDraftOf(stored(), id) ?? {}, item.record).gained.length === 0 &&
      settle(item, t.heldMerged(bibSourceLabel(now)), false, say));
  };

  if (held.length === 0) return <p ref={empty} tabIndex={-1} role="status">{message}</p>;
  return <section className={styles.content} aria-label={t.heldTitle(held.length)} data-held-records="">
    <h3 ref={heading} tabIndex={-1} className={o.group}>{t.heldTitle(held.length)}</h3>
    <p className={o.note}>{t.heldNote}</p>
    <ul className={styles.list}>
      {held.slice(0, SHOWN).map((item) => {
        const { record } = item;
        const twin = currentTwin(item, pool);
        const { gained, differs } = twin ? compareSources(twin, record) : { gained: [], differs: [] };
        const ready = toDocumentSource(record, "00000000-0000-4000-8000-000000000000", today());
        const missing = missingFields({ ...record, accessed: today() });
        const label = name(item);
        const reason = twin ? t.heldTwin(bibSourceLabel(twin), String(twin.title)) : record.type === "unsupported" ? t.heldType
          : !record.title && record.authors.length === 0 && record.year === undefined ? t.heldUnread
          : missing.length > 0 ? t.missing(missing.join(", ")) : !ready ? t.heldCheck
          : sources.length >= MAX_DOCUMENT_SOURCES ? t.heldFull : t.heldReady;
        return <li key={`${item.n}:${record.type}:${record.title}:${record.year}`} className={styles.item}>
          <strong>{label}</strong>
          {record.title && <span>{t.heldPlace(item.n)}{record.authors.length > 0 ? `, ${bibSourceLabel(record)}` : ""}</span>}
          <small>{reason}</small>
          {gained.length > 0 && <small>{t.heldGains(gained.join(", "))}</small>}
          {differs.length > 0 && <small>{t.heldDiffers(differs.join(", "))}</small>}
          {editable && open !== item && <div className={styles.row}>
            {twin && gained.length > 0 && <button type="button" className={o.soft} aria-label={`${t.heldMerge}: ${label}`} onClick={() => void merge(item, twin)}>{t.heldMerge}</button>}
            {ready
              ? <button type="button" className={o.quiet} aria-label={`${twin ? t.heldSeparate : t.heldAdd}: ${label}`} onClick={() => void add(item, draftOfReady(ready))}>{twin ? t.heldSeparate : t.heldAdd}</button>
              : <button type="button" className={twin ? o.quiet : o.soft} aria-label={`${t.complete}: ${label}`} onClick={() => { setMessage(""); setOpen(item); }}>{t.complete}</button>}
            <button type="button" className={o.quiet} aria-label={`${t.heldRemove}: ${label}`} onClick={() => remove(item)}>{t.heldRemove}</button>
          </div>}
          {open === item && <div hidden={!editable} inert={!editable}><SourceForm open embedded pending={message === t.heldSaving} initial={draftOf(item)} onClose={() => { setOpen(null); heading.current?.focus(); }}
            onSubmit={(draft) => void add(item, draft)} /></div>}
        </li>;
      })}
    </ul>
    {held.length > SHOWN && <small>{t.heldMore(held.length - SHOWN)}</small>}
    <p role="status">{message}</p>
  </section>;
}

const name = ({ n, record }: HeldRecord) => record.title || t.heldPlace(n);
function draftOfReady({ id: _id, ...draft }: Record<string, unknown>) { return draft as unknown as SourceDraft; }
