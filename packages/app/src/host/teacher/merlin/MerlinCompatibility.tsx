"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card, Select, TextField } from "@ductura/ui";
import { buildFeedbackZip, CompatError, MAX_ENTRIES, MAX_ZIP_BYTES, readDestinations, type Destination } from "./compat";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import styles from "./MerlinCompatibility.module.css";
import { compatMessages as text } from "./compat.messages.hr";

type Selection = { participantId: string; file: File };
const messageFor = (error: unknown) => text.error[error instanceof CompatError ? error.code : "unknown"];

/** Local preparation only: no Ductura grade record, uploads, new API or inferred identity mapping. */
export function MerlinCompatibility() {
  const [template, setTemplate] = useState<Uint8Array | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [participant, setParticipant] = useState("");
  const [files, setFiles] = useState<Selection[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const sequence = useRef(0);
  const running = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; sequence.current++; };
  }, []);
  const resetConfirmation = () => { setConfirmed(false); setReady(false); setError(""); };

  async function loadTemplate(file: File | undefined) {
    if (running.current) return;
    const request = ++sequence.current;
    setTemplate(null); setDestinations([]); setParticipant(""); setFiles([]); resetConfirmation();
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > MAX_ZIP_BYTES) throw new CompatError("limit");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const options = readDestinations(bytes);
      if (request === sequence.current) { setTemplate(bytes); setDestinations(options); }
    } catch (e) { if (request === sequence.current) setError(messageFor(e)); }
    finally { if (request === sequence.current) setBusy(false); }
  }

  function addFiles(selected: File[]) {
    resetConfirmation();
    if (!destinations.some(d => d.id === participant)) return setError(text.error.mapping);
    const next = [...files, ...selected.map(file => ({ participantId: participant, file }))];
    if (next.length > MAX_ENTRIES || next.reduce((n, item) => n + item.file.size, 0) > MAX_ZIP_BYTES) return setError(text.error.limit);
    setFiles(next);
  }

  async function download() {
    if (!template || !confirmed || !files.length || busy || running.current) return;
    running.current = true; setBusy(true); setError(""); setReady(false);
    try {
      const mapped = [];
      for (const { participantId, file } of files) mapped.push({ participantId, name: file.name, data: new Uint8Array(await file.arrayBuffer()) });
      if (!active.current) return;
      const zip = buildFeedbackZip(template, mapped);
      downloadBlob(new Blob([new Uint8Array(zip)], { type: "application/zip" }), "merlin-povratne-datoteke.zip");
      setReady(true); setConfirmed(false);
    } catch (e) { if (active.current) setError(messageFor(e)); }
    finally {
      running.current = false; if (active.current) setBusy(false);
    }
  }

  return (
    <Card level={2} title={text.title}>
      <p className="note">{text.intro}</p>
      <details className={styles.more}>
        <summary>{text.more}</summary>
        <p className="meta">{text.scope}</p>
        <p className="meta">{text.grade}</p>
      </details>
      <TextField label={text.template} type="file" accept=".zip,application/zip" disabled={busy}
        onChange={event => { const selected = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void loadTemplate(selected); }} />
      {destinations.length > 0 && <>
        <p className="meta" role="status">{text.count} {destinations.length}</p>
        <Select label={text.participant} options={[{ value: "", label: text.choose }, ...destinations.map(d => ({ value: d.id, label: `${d.label} (${d.id})` }))]}
          value={participant} onChange={event => { setParticipant(event.target.value); resetConfirmation(); }} />
        <TextField label={text.feedback} type="file" accept=".pdf,.docx" multiple disabled={busy || !participant}
          onChange={event => { const selected = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; addFiles(selected); }} />
        {files.length > 0 && <>
          <ul className={styles.list}>{files.map(({ participantId, file }, index) => <li key={`${participantId}:${index}`}>
            {destinations.find(d => d.id === participantId)?.label} ({participantId}) — {file.name}{" "}
            <Button tone="secondary" disabled={busy} onClick={() => { setFiles(items => items.filter((_, i) => i !== index)); resetConfirmation(); }}>{text.remove}</Button>
          </li>)}</ul>
          <label className={styles.confirm}><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} /> {text.confirm}</label>
          <div className="acts"><Button disabled={!confirmed || busy} busy={busy} onClick={() => void download()}>{text.download}</Button></div>
        </>}
      </>}
      {error && <p role="alert" className="banner">{error}</p>}
      {ready && <p role="status" className="note">{text.ready}</p>}
    </Card>
  );
}
