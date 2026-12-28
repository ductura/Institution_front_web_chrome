"use client";

import { PrivateNotebook } from "./PrivateNotebook";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog, FileInput } from "@ductura/ui";

import { formatDateTimeHr } from "@/lib/i18n/hr";
import { studioAi } from "./studio-ai";
import { readStudioFile, type StudioBlock } from "./studio-package";
import { useImportPoint } from "./import-point";
import { importPointHr } from "./import-point.messages.hr";
import { confirmStudioImport, type StudioTransfer } from "./studio-client";
import { captureStudioTarget, insertStudio, preflightStudio } from "./studio-insert";
import { acceptedSelection, previewText, selectedBlocks } from "./studio-selection";
import { clearStudioResume, loadStudioResume, saveStudioResume, studioResumeKey, type StudioResume } from "./studio-resume";
import { studioHr as t } from "./studio-messages.hr";
import styles from "./StudioImport.module.css";

type Props = {
  studentId?: string | undefined;
  documentId: string;
  assignmentId?: string;
  client?: Parameters<typeof confirmStudioImport>[4];
  editor: Parameters<typeof captureStudioTarget>[0];
  target: ReturnType<typeof captureStudioTarget>;
  initialFile?: File;
  onClose: () => void;
  onDone: (message: string) => void;
};
type Received = {
  receipt: Awaited<ReturnType<typeof confirmStudioImport>>;
  accepted: StudioBlock[];
  skipped: number;
};

// Opening the dialog twice is not a durable save. A newly mounted editor
// can confirm that the submitted selection survived a document reload.
const insertedHere = new WeakMap<Props["editor"], Set<string>>();

function Picture({ block }: { block: StudioBlock }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const png = block.assets.find((asset) => asset.type === "image/png");
    setUrl("");
    if (!png) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setUrl(reader.result);
    };
    reader.readAsDataURL(new Blob([Uint8Array.from(png.bytes)], { type: "image/png" }));
    return () => {
      reader.onload = null;
      if (reader.readyState === FileReader.LOADING) reader.abort();
    };
  }, [block]);
  return url ? <img alt={block.title} src={url} /> : null;
}

function BlockPreview({ block }: { block: StudioBlock }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details className={styles.preview} onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary aria-label={t.preview + " · " + block.title}>{t.preview}</summary>
      {expanded && (block.kind === "text" || block.kind === "code"
        ? <pre>{previewText(block)}</pre>
        : <Picture block={block} />)}
    </details>
  );
}

// Untrusted text from the package: shown as plain text only, never as markup or links.
function AiStatement({ block }: { block: StudioBlock }) {
  const ai = studioAi(block);
  if (!ai) return null;
  return (
    <div className={styles.ai}>
      {ai.rows.map((row, i) => <div key={i}>
        <small>{t.ai}, <bdi>{row.tool}</bdi>, <time dateTime={row.at}>{formatDateTimeHr(row.at)}</time></small>
        {row.prompt ? <details>
          <summary>{t.aiPrompt}</summary>
          <pre>{row.prompt}</pre>
        </details> : <small>{t.aiNoPrompt}</small>}
      </div>)}
      {ai.unreadable && <small>{t.aiUnreadable}</small>}
    </div>
  );
}

export function StudioImport(props: Props) {
  // Never reuse a previous student's pending selection or in-memory receipt.
  return <ImportSession key={JSON.stringify([props.studentId, props.documentId, props.assignmentId])} {...props} />;
}

function ImportSession({ studentId, documentId, assignmentId, client, editor, target, initialFile, onClose, onDone }: Props) {
  const [file, setFile] = useState(initialFile);
  const [blocks, setBlocks] = useState<StudioBlock[]>([]);
  const [ids, setIds] = useState(new Set<string>());
  const [history, setHistory] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);
  const [destination, setDestination] = useState(target);
  const [option, setOption] = useState("cursor");
  const [summary, setSummary] = useState("");
  const [received, setReceived] = useState<Received | null>(null);
  const transfer = useRef<StudioTransfer>({});
  const point = useImportPoint(documentId, client);
  const [resume, setResume] = useState<StudioBlock[] | null>(null);
  const [resumeKey, setResumeKey] = useState<string | null>(null);
  const [restored, setRestored] = useState<StudioResume | null>(null);
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const selected = selectedBlocks(blocks, ids);
  const count = selected.reduce((sum, block) => sum + (block.history?.length ?? 0), 0);
  const needsConsent = restored?.includeHistory === true && (!history || count === 0);
  const resetSelection = () => {
    setIds(new Set()); setHistory(false); setError(""); setNotice("");
    setRestored(null); setResume(null); setReceived(null);
    delete transfer.current.checkpoint;
  };
  const discard = () => {
    if (locked.current) return;
    resetSelection();
    if (resumeKey && !clearStudioResume(resumeKey)) setNotice(t.clearFailed);
  };
  useEffect(() => {
    const task: StudioTransfer = { current: () => transfer.current === task && !editor.isDestroyed && editor.isEditable };
    transfer.current = task;
    return () => { transfer.current = {}; };
  }, [editor, documentId, assignmentId]);
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setReading(true);
    void readStudioFile(file).then(async (rows) => {
      if (cancelled) return;
      const key = await studioResumeKey({ studentId, documentId }, file);
      if (cancelled) return;
      setBlocks(rows);
      setResumeKey(key);
      if (!rows.length) return setError(t.empty);
      const saved = loadStudioResume(key);
      if (!saved) return;
      const savedIds = new Set(saved.selectedIds);
      const matches = selectedBlocks(rows, savedIds);
      if (matches.length !== saved.selectedIds.length || matches.some((row, i) => row.id !== saved.selectedIds[i]) ||
          (saved.includeHistory && !matches.some(row => row.history?.length))) {
        clearStudioResume(key);
        return;
      }
      const plan = preflightStudio(editor, target, "cursor", matches);
      if (plan.ok && !plan.accepted.length) {
        if (key && !insertedHere.get(editor)?.has(key)) clearStudioResume(key);
        return;
      }
      setIds(savedIds);
      setRestored(saved);
      setHistory(false); // The prior choice is a hint, never permission to send history.
    }).catch((e: unknown) => {
      if (!cancelled) setError(e instanceof Error ? e.message : t.failed);
    }).finally(() => { if (!cancelled) setReading(false); });
    return () => { cancelled = true; };
  }, [file, studentId, documentId, editor, target]);

  const choose = (id: string) => {
    const next = new Set(ids);
    if (next.has(id)) next.delete(id); else next.add(id);
    setIds(next);
    setHistory(false); // Consent applies only to the exact selection the student saw.
    setError("");
  };
  const retryTarget = (message: string) => {
    setDestination(captureStudioTarget(editor));
    setOption("cursor");
    setError(message);
  };
  const confirm = async () => {
    if (locked.current || needsConsent || !selected.length || editor.isDestroyed || !editor.isEditable) return;
    locked.current = true;
    setSending(true);
    setError("");
    let pending = received;
    const task = transfer.current;
    let outgoing: StudioBlock[] | null = null;
    try {
      if (!pending) {
        if (navigator.onLine === false) return setError(t.offline);
        const plan = preflightStudio(editor, destination, option, selected);
        if (!plan.ok) return retryTarget(plan.message);
        if (!plan.accepted.length) {
          if (restored) {
            if (resumeKey && !insertedHere.get(editor)?.has(resumeKey)) clearStudioResume(resumeKey);
            setRestored(null);
          }
          return setError(t.duplicate);
        }
        // A receipt cannot be applied to a partial selection. Never silently
        // shrink the original POST if this work has changed since interruption.
        const requested = resume ?? (restored ? selected : selectedBlocks(selected, new Set(plan.accepted)));
        if (requested.some(block => plan.skipped.includes(block.id))) return setError(t.partial);
        const includeHistory = history && requested.some(block => block.history?.length);
        const stopped = await point(() => task === transfer.current);
        if (task !== transfer.current) return;
        if (stopped) return setError(stopped);
        if (editor.isDestroyed || !editor.isEditable) return setError(importPointHr.readOnly);
        outgoing = requested;
        if (studentId) {
          const selection = { selectedIds: requested.map(block => block.id), includeHistory };
          // A second tab may have started a different import since preview.
          const existing = loadStudioResume(resumeKey);
          if (existing && (existing.includeHistory !== includeHistory ||
              existing.selectedIds.length !== requested.length ||
              existing.selectedIds.some((id, i) => requested[i]?.id !== id))) return setError(t.otherSelection);
          if (saveStudioResume(resumeKey, selection)) {
            setRestored(selection);
            setIds(new Set(selection.selectedIds));
            setHistory(includeHistory);
          } else setNotice(t.storageFailed);
        }
        const receipt = await confirmStudioImport(documentId, requested, includeHistory, assignmentId, client, task);
        if (task !== transfer.current) return;
        const accepted = acceptedSelection(requested, receipt.acceptedIds, receipt.skippedIds, includeHistory);
        if (!accepted) return setError(t.received);
        if (!accepted.length) {
          clearStudioResume(resumeKey);
          setRestored(null);
          return setError(t.recorded);
        }
        pending = { receipt, accepted, skipped: selected.length - requested.length };
        setReceived(pending);
      } else {
        // Retrying insertion against a new target must preserve that target too, without a second import request.
        const stopped = await point(() => task === transfer.current);
        if (task !== transfer.current) return;
        if (stopped) return setError(stopped);
      }
      // A receipt may arrive after an edit. Recheck the target before the only editor write.
      if (editor.isDestroyed || !editor.isEditable) return setError(t.received);
      const result = insertStudio(editor, destination, option, pending.accepted, pending.receipt);
      if (!result.ok) return retryTarget(t.received + " " + result.message);
      // An editor transaction is not a durable save. Keep the marker until the
      // next open confirms the selected blocks are already present.
      if (resumeKey) {
        const keys = insertedHere.get(editor) ?? new Set<string>();
        keys.add(resumeKey);
        insertedHere.set(editor, keys);
      }
      const message = t.done(result.accepted.length, pending.skipped + result.skipped.length);
      const skipped = pending.receipt.skippedIds.length;
      if (skipped) setSummary(message + " · " + t.serverSkipped(skipped));
      else onDone(message);
    } catch (e) {
      if (task !== transfer.current) return;
      if (task.checkpoint && outgoing) setResume(outgoing);
      setError(pending ? t.received : e instanceof Error ? e.message : t.failed);
    } finally {
      locked.current = false;
      if (task === transfer.current) setSending(false);
    }
  };

  if (summary) {
    const finish = () => onDone(summary);
    return <Dialog open sheet title={t.title} onClose={finish} actions={<Button onClick={finish}>{t.close}</Button>}>
      <p role="status">{summary}</p>
      <p>{t.recorded}</p>
    </Dialog>;
  }
  const close = () => { if (!locked.current) onClose(); };
  return (
    <Dialog open sheet title={t.title} dismissible={!sending} onClose={close} error={error} actions={<>
      <Button tone="quiet" disabled={sending} onClick={close}>{t.cancel}</Button>
      {blocks.length > 0 && <Button busy={sending} disabled={!selected.length || sending || needsConsent} onClick={() => void confirm()}>
        {sending ? t.busy : received ? t.retry : resume || restored ? t.resume : t.submit}
      </Button>}
    </>}>
      <div className={styles.form}>
        {!received && !restored && !resume && <p>{t.local}</p>}
        {studentId && <PrivateNotebook key={JSON.stringify([studentId,documentId])} studentId={studentId} documentId={documentId}/>}
        {!received && resume && <p>{t.interrupted}</p>}
        {!file ? <>
          <label htmlFor="studio-package">{t.file}</label>
          <FileInput id="studio-package" accept=".ductura" onChange={(e) => setFile(e.target.files?.[0])} />
          <small>{t.help} {t.limits}</small>
          {studentId && <small>{t.reopen}</small>}
        </> : !received && <div className={styles.meta}>
          <bdi>{file.name}</bdi>
          <Button tone="ghost" disabled={sending || !!resume} onClick={() => { resetSelection(); setBlocks([]); setResumeKey(null); setFile(undefined); setReading(false); }}>{t.replace}</Button>
        </div>}
        {reading && <p role="status">{t.read}</p>}
        {!!blocks.length && <>
          {notice && <small role="status">{notice}</small>}
          {!sending && (restored || resume || received) && <div>
            {restored && !resume && !received && <p role="status">
              {t.restored} {restored.includeHistory ? (!history && t.reconfirm) : t.without}
            </p>}
            <Button tone="ghost" onClick={discard}>{t.discard}</Button>
            <small>{t.localOnly}</small>
          </div>}
          {received ? <p role="status">{t.chooseAgain}</p> : <>
            <fieldset className={styles.list} disabled={sending || !!resume || !!restored}>
              <legend>{t.choose} · <span role="status">{t.selected(ids.size, blocks.length)}</span></legend>
              {blocks.map((block) => <div key={block.id} className={styles.row}>
                <label>
                  <input type="checkbox" checked={ids.has(block.id)} onChange={() => choose(block.id)} />
                  <span><bdi>{block.title}</bdi><small>{t.kinds[block.kind]}</small></span>
                </label>
                <BlockPreview block={block} />
                <AiStatement block={block} />
              </div>)}
            </fieldset>
            {selected.some((block) => block.assets.length) && <small>
              {t.attachments} {selected.some((block) => block.kind === "model") && t.model}{" "}
              {selected.some((block) => block.kind === "code") && t.code}
            </small>}
            {selected.some((block) => studioAi(block)) && <small>{t.aiSent}</small>}
            {selected.some((block) => block.historyOmitted) && <small>{t.omitted}</small>}
            {count > 0 ? <>
              <label className={styles.consent}>
                <input type="checkbox" disabled={sending || !!resume || restored?.includeHistory === false} checked={history} onChange={(e) => setHistory(e.target.checked)} />
                {t.history(count)}
              </label>
              {(history || restored?.includeHistory) && <small>{t.privacy}</small>}
            </> : <small>{t.without}</small>}
          </>}
          {!received && <small>{importPointHr.note}</small>}
          <label htmlFor="studio-target">{t.target}</label>
          <select id="studio-target" value={option} disabled={sending} onChange={(e) => { setOption(e.target.value); setError(""); }}>
            {destination.options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </>}
      </div>
    </Dialog>
  );
}
