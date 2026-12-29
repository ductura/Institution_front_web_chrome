"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { postTimeMachineCheckpoint } from "@/client/time-machine";
import { useLocalIsolatedEditIfAny, type useLocalEditor } from "@/components/editor/LocalDocument";
import { oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { readSourceNotes } from "@/client/source-notebook";
import { listProofs } from "@/client/source-proofs";
import type { BibSource } from "./bibliography-model";
import { compareSources, sourceDetails, mergeSourcesTransaction } from "./duplicates";
import { bibliographyStudentHr as t } from "./messages.hr";
import styles from "./StudentBibliography.module.css";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

/** Whether the server keeps proofs or notes under this source; they would lose their source if it left the list. */
async function hasOwn(documentId: string, assignmentId: string | undefined, sourceId: string): Promise<boolean | null> {
  if (assignmentId === undefined) return false;
  const [proofs, notes] = await Promise.all([listProofs(assignmentId, sourceId), readSourceNotes(documentId, sourceId)]);
  if (proofs.kind === "ok" && proofs.proofs.length > 0 || notes.kind === "ready" && notes.notes.length > 0) return true;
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
      if (own !== false) return setMessage(own ? t.mergeOwn(which(dropped)) : t.mergeUnknown);
      if (!isolated || !current() || !editor.isEditable || editor.view.composing) return setMessage(t.heldFailed);
      // The panel refreshes after typing pauses. Check both displayed records against the live document.
      const sources = editor.state.doc.attrs.sources;
      if (!Array.isArray(sources) || [kept, dropped].some(({ id, raw }) =>
        JSON.stringify(sources.find((s) => s?.id === id)) !== JSON.stringify(raw))) return setMessage(t.heldFailed);
      const tr = mergeSourcesTransaction(editor.state, kept.id, dropped.id);
      if (!tr) return setMessage(t.heldFailed);
      const wanted = () => current() && !editor.view.composing && editor.state.doc === tr.before;
      holding.current = request;
      setBusy(t.mergeSaving);
      let merged = false;
      await isolated.run(async context => {
        const revision = context.before.revision;
        if (context.editor !== editor || !wanted() || !context.current() || !Number.isSafeInteger(revision) || revision < 1) return false;
        const point = await postTimeMachineCheckpoint(documentId, t.mergePoint, undefined, revision);
        if ((point.kind !== "saved" && point.kind !== "alreadySaved") || point.revision !== revision ||
          !wanted() || !context.current() || !context.apply(tr)) return false;
        if ((editor.state.doc.attrs.sources as { id?: unknown }[]).some((s) => s?.id === dropped.id)) return false;
        // Applying removes this pair from the panel before the receipt may arrive.
        merged = true;
        notify.current(kept.id, dropped.id);
        return true;
      }, { wanted });
      if (!merged && current()) setMessage(t.heldFailed);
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
    {([[t.mergeFirst, first], [t.mergeSecond, second]] as const).map(([name, s]) => <span key={name}>{name}: {s.label}. {s.title}. {sourceDetails(s.raw)}</span>)}
    {differs.length > 0 && <small>{t.mergeDiffers(differs.join(", "))}</small>}
    {editable && <>
      <small>{t.mergeNote}</small>
      <div className={styles.row}>
        <button type="button" className={o.quiet} disabled={!!busy} aria-label={`${t.mergeKeepFirst}: ${first.title}`} onClick={() => void keep(first, second)}>{t.mergeKeepFirst}</button>
        <button type="button" className={o.quiet} disabled={!!busy} aria-label={`${t.mergeKeepSecond}: ${second.title}`} onClick={() => void keep(second, first)}>{t.mergeKeepSecond}</button>
      </div>
    </>}
    <p role="status">{busy || message}</p>
  </>;
}
