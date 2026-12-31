"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { personalSources } from "./personal-sources";
import { mergeAtPoint } from "./merge-point";
import { useLocalIsolatedEditIfAny, type useLocalEditor } from "@/components/editor/LocalDocument";
import { oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { readSourceNotes } from "@/client/source-notebook";
import { listProofs } from "@/client/source-proofs";
import type { BibSource } from "./bibliography-model";
import { citationCount } from "../../sources-mention/mention-model";
import { protectedSource } from "../../sources-mention/source-preservation";
import { compareSources, sourceDetails, mergeSourcesTransaction } from "./duplicates";
import { bibliographyStudentHr as t } from "./messages.hr";
import styles from "./StudentBibliography.module.css";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

/** Whether the server keeps proofs or notes under this source; they would lose their source if it left the list. */
async function hasOwn(documentId: string, assignmentId: string | undefined, sourceId: string): Promise<boolean | null | "unregistered"> {
  if (assignmentId === undefined) return false;
  const [proofs, notes] = await Promise.all([listProofs(assignmentId, sourceId), readSourceNotes(documentId, sourceId)]);
  if (proofs.kind === "ok" && proofs.proofs.length > 0 || notes.kind === "ready" && notes.notes.length > 0) return true;
  if (proofs.kind === "greska" && proofs.code === "not_found" && notes.kind === "unavailable" && notes.notFound) return "unregistered";
  return proofs.kind === "ok" && notes.kind === "ready" ? false : null;
}

/** ED-POB-28: two sources of the work that may be one. The student picks which stays; undo brings both back. */
export function MergeDouble({ documentId, assignmentId, editor, first, second, editable, onMerged }: {
  documentId: string; assignmentId: string | undefined; editor: Editor; first: BibSource; second: BibSource; editable: boolean;
  onMerged: (keepId: string, dropId: string) => void;
}) {
  const isolated = useLocalIsolatedEditIfAny();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const pending = useRef<symbol | null>(null);
  const holding = useRef<symbol | null>(null);
  const notify = useRef(onMerged);
  useLayoutEffect(() => { notify.current = onMerged; }, [onMerged]);
  useLayoutEffect(() => {
    setBusy("");
    setMessage("");
    return () => { pending.current = null; };
  }, [documentId, assignmentId, editor, first.id, second.id]);
  useLayoutEffect(() => {
    // Cancel a proof check if editing stops. The isolated writer itself temporarily disables editing.
    if (!editable && pending.current !== holding.current) {
      pending.current = null;
      setBusy("");
    }
  }, [editable]);
  const keepFirst = editable && !protectedSource(editor.state.doc, second.raw, first.raw);
  const keepSecond = editable && !protectedSource(editor.state.doc, first.raw, second.raw);
  const { differs } = compareSources(first.raw, second.raw);
  const keep = async (kept: BibSource, dropped: BibSource) => {
    if (pending.current) return;
    const request = Symbol();
    pending.current = request;
    setBusy(t.mergeBusy);
    setMessage("");
    const own = await hasOwn(documentId, assignmentId, dropped.id).catch(() => null);
    if (pending.current !== request) return;
    const current = () => pending.current === request && !editor.isDestroyed;
    try {
      if (own === null || own === true) return setMessage(own ? t.mergeOwn(which(dropped)) : t.mergeUnknown);
      if (!isolated || !current() || !editor.isEditable || editor.view.composing) return setMessage(t.heldFailed);
      // The panel refreshes after typing pauses. Check both displayed records against the live document.
      const sources = editor.state.doc.attrs.sources;
      if (!Array.isArray(sources) || [kept, dropped].some(({ id, raw }) =>
        JSON.stringify(sources.find((s) => s?.id === id)) !== JSON.stringify(raw))) return setMessage(t.heldFailed);
      const tr = mergeSourcesTransaction(editor.state, kept.id, dropped.id);
      if (!tr) return setMessage(t.heldFailed);
      holding.current = request;
      setBusy(t.mergeSaving);
      let unknown = false;
      const merged = await mergeAtPoint(editor, documentId, isolated, tr, current, () => {
        if ((editor.state.doc.attrs.sources as { id?: unknown }[]).some((s) => s?.id === dropped.id)) return false;
        notify.current(kept.id, dropped.id);
        return true;
      }, undefined, "merge", own === "unregistered" && assignmentId !== undefined
        ? async before => {
          unknown = !await personalSources(assignmentId, documentId, before, kept, dropped);
          return !unknown;
        } : undefined);
      if (!merged && current()) setMessage(unknown ? t.mergeUnknown : t.heldFailed);
    } finally {
      if (holding.current === request) holding.current = null;
      if (pending.current === request) {
        pending.current = null;
        setBusy("");
      }
    }
  };
  const which = (s: BibSource) => (s === first ? t.mergeFirst : t.mergeSecond);
  return <>
    {([[t.mergeFirst, first], [t.mergeSecond, second]] as const).map(([name, s]) => <span key={name}>{name}: {s.label}. {s.title}. {sourceDetails(s.raw)}<br />{t.mergeCited(citationCount(editor.state.doc, s.id))}</span>)}
    {differs.length > 0 && <small>{t.mergeDiffers(differs.join(", "))}</small>}
    {editable && <>
      {(!keepFirst || !keepSecond) && <small>{t.mergeProtected}</small>}
      {(keepFirst || keepSecond) && <small>{t.mergeNote}</small>}
      <div className={styles.row}>
        <button type="button" className={o.quiet} disabled={!!busy || !keepFirst} aria-label={`${t.mergeKeepFirst}: ${first.title}`} onClick={() => void keep(first, second)}>{t.mergeKeepFirst}</button>
        <button type="button" className={o.quiet} disabled={!!busy || !keepSecond} aria-label={`${t.mergeKeepSecond}: ${second.title}`} onClick={() => void keep(second, first)}>{t.mergeKeepSecond}</button>
      </div>
    </>}
    <p role="status">{busy || message}</p>
  </>;
}
