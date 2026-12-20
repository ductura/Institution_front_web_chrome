"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { readStudioFile, type StudioBlock } from "./studio-package";
import { confirmStudioImport, type StudioTransfer } from "./studio-client";
import { captureStudioTarget, insertStudio, preflightStudio } from "./studio-insert";
import { acceptedSelection, previewText, selectedBlocks } from "./studio-selection";
import { studioHr as t } from "./studio-messages.hr";
import styles from "./StudioImport.module.css";

type Props = {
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
    <details onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary aria-label={t.preview + " · " + block.title}>{t.preview}</summary>
      {expanded && (block.kind === "text" || block.kind === "code"
        ? <pre>{previewText(block)}</pre>
        : <Picture block={block} />)}
    </details>
  );
}

export function StudioImport({ documentId, assignmentId, client, editor, target, initialFile, onClose, onDone }: Props) {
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
  const [resume, setResume] = useState<StudioBlock[] | null>(null);
  const locked = useRef(false);
  const selected = selectedBlocks(blocks, ids);
  const count = selected.reduce((sum, block) => sum + (block.history?.length ?? 0), 0);
  const reset = () => { setIds(new Set()); setHistory(false); setError(""); setBlocks([]); };
  useEffect(() => {
    const task: StudioTransfer = { current: () => transfer.current === task && !editor.isDestroyed && editor.isEditable };
    transfer.current = task;
    return () => { transfer.current = {}; };
  }, [editor, documentId, assignmentId]);
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setReading(true);
    void readStudioFile(file).then((rows) => {
      if (!cancelled) {
        setBlocks(rows);
        if (!rows.length) setError(t.empty);
      }
    }).catch((e: unknown) => {
      if (!cancelled) setError(e instanceof Error ? e.message : t.failed);
    }).finally(() => { if (!cancelled) setReading(false); });
    return () => { cancelled = true; };
  }, [file]);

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
    if (locked.current || !selected.length || editor.isDestroyed || !editor.isEditable) return;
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
        if (!plan.accepted.length) return setError(t.duplicate);
        const requested = resume ?? selectedBlocks(selected, new Set(plan.accepted));
        outgoing = requested;
        const receipt = await confirmStudioImport(documentId, requested, history && count > 0, assignmentId, client, task);
        if (task !== transfer.current) return;
        const accepted = acceptedSelection(requested, receipt.acceptedIds, receipt.skippedIds, history);
        if (!accepted) return setError(t.received);
        if (!accepted.length) return setError(t.recorded);
        pending = { receipt, accepted, skipped: selected.length - requested.length };
        setReceived(pending);
      }
      // A receipt may arrive after an edit. Recheck the target before the only editor write.
      if (editor.isDestroyed || !editor.isEditable) return setError(t.received);
      const result = insertStudio(editor, destination, option, pending.accepted, pending.receipt);
      if (!result.ok) return retryTarget(t.received + " " + result.message);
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
      {blocks.length > 0 && <Button busy={sending} disabled={!selected.length || sending} onClick={() => void confirm()}>
        {sending ? t.busy : received ? t.retry : resume ? t.resume : t.submit}
      </Button>}
    </>}>
      <div className={styles.form}>
        {!received && <p>{resume ? t.interrupted : t.local}</p>}
        {!file ? <>
          <label htmlFor="studio-package">{t.file}</label>
          <input id="studio-package" type="file" accept=".ductura" onChange={(e) => setFile(e.target.files?.[0])} />
          <small>{t.help} {t.limits}</small>
        </> : !received && <div className={styles.meta}>
          <bdi>{file.name}</bdi>
          <Button tone="ghost" disabled={sending || !!resume} onClick={() => { reset(); setFile(undefined); setReading(false); }}>{t.replace}</Button>
        </div>}
        {reading && <p role="status">{t.read}</p>}
        {!!blocks.length && <>
          {received ? <p role="status">{t.chooseAgain}</p> : <>
            <fieldset className={styles.list} disabled={sending || !!resume}>
              <legend>{t.choose} · <span role="status">{t.selected(ids.size, blocks.length)}</span></legend>
              {blocks.map((block) => <div key={block.id} className={styles.row}>
                <label>
                  <input type="checkbox" checked={ids.has(block.id)} onChange={() => choose(block.id)} />
                  <span><bdi>{block.title}</bdi><small>{t.kinds[block.kind]}</small></span>
                </label>
                <BlockPreview block={block} />
              </div>)}
            </fieldset>
            {selected.some((block) => block.assets.length) && <small>
              {t.attachments} {selected.some((block) => block.kind === "model") && t.model}{" "}
              {selected.some((block) => block.kind === "code") && t.code}
            </small>}
            {selected.some((block) => block.historyOmitted) && <small>{t.omitted}</small>}
            {count > 0 ? <>
              <label className={styles.consent}>
                <input type="checkbox" disabled={sending || !!resume} checked={history} onChange={(e) => setHistory(e.target.checked)} />
                {t.history(count)}
              </label>
              {history && <small>{t.privacy}</small>}
            </> : <small>{t.without}</small>}
          </>}
          <label htmlFor="studio-target">{t.target}</label>
          <select id="studio-target" value={option} disabled={sending} onChange={(e) => { setOption(e.target.value); setError(""); }}>
            {destination.options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </>}
      </div>
    </Dialog>
  );
}
