import { useEffect, useState } from "react";
import { goToSignIn } from "@/client/api";
import { useRevisionPlayback } from "../../shared/revision-playback/useRevisionPlayback";
import { timeOf } from "./model";
import { readRecord, type AddinRecord, type Read, type RecordText } from "./read";
import { addinWordText as t } from "./messages.hr";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import styles from "./AddinWordPage.module.css";
import { useRegion } from "../../settings/region/use-region";

type Props = {
  assignmentId: string;
  here: string;
  records: readonly AddinRecord[];
  call: (signal?: AbortSignal) => Parameters<typeof readRecord>[0];
};

// The list is newest first. Reverse ties too, and never mix different paired documents.
export function SnapshotReplay({ linkId, ...props }: Props & { linkId: string }) {
  const records = props.records.filter(r => r.linkId === linkId && r.kind === "snapshot")
    .reverse().sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt));
  if (records.length < 2) return null;
  const key = JSON.stringify([props.assignmentId, linkId]);
  return <Sequence key={key} {...props} records={records} />;
}

function Sequence({ assignmentId, here, records, call }: Props) {
  const region = useRegion("hr");
  const [attempt, retry] = useState(0);
  // Polling can append a snapshot or move an older one beyond the visible page.
  // Never switch the reader to a different document state at the same offset.
  const [recordId, pick] = useState<string | null>(null);
  const position = records.findIndex(r => r.recordId === recordId);
  const index = position < 0 ? null : position;
  const [result, setResult] = useState<{ id: string; read: Read<RecordText> } | null>(null);
  const selected = index === null ? undefined : records[index];
  const id = selected?.recordId;
  const read = result?.id === id ? result?.read : undefined;
  const valid = read?.kind === "ok" && read.value.recordId === id && read.value.kind === "snapshot" &&
    read.value.linkId === selected?.linkId && read.value.source === selected?.source;
  const last = records.length - 1;
  const playback = useRevisionPlayback(records.map(r => r.recordId), id ?? null,
    !read ? "loading" : valid ? "ready" : "error", pick);

  useEffect(() => {
    if (!id) { pick(null); setResult(null); return; }
    const controller = new AbortController();
    void readRecord(call(controller.signal), assignmentId, id).then(value => {
      if (controller.signal.aborted) return;
      if (value.kind === "signedOut") goToSignIn(here);
      setResult({ id, read: value });
    });
    return () => controller.abort();
  }, [assignmentId, call, here, id, attempt]);

  const seek = (next: number | null) => { playback.pause(); setResult(null); pick(next === null ? null : records[next]!.recordId); };
  return <section aria-label={t.snapshots} className={styles.replay}>
    <div className={sheet.wrap}>
      {read && !valid ? <button type="button" className={look.btn} onClick={() => { setResult(null); retry(n => n + 1); }}>{t.retry}</button>
        : <button type="button" className={look.btn} onClick={playback.toggle}>{playback.playing ? t.pause : index === last ? t.repeat : t.play}</button>}
      {selected && index !== null && <>
        <button type="button" className={look.btn} disabled={!index} onClick={() => seek(index - 1)}>{t.previous}</button>
        <button type="button" className={look.btn} disabled={index === last} onClick={() => seek(index + 1)}>{t.next}</button>
        <button type="button" className={look.link} onClick={() => seek(null)}>{t.closeSequence}</button>
      </>}
    </div>
    <p className={sheet.fine}>{t.sequenceInfo}</p>
    {selected && index !== null && <>
      <p role="status">{index + 1} / {records.length}, {timeOf(selected.receivedAt, region)}</p>
      {!read ? <p>{t.textLoading}</p> : valid ? <p className={`${sheet.sheet} ${styles.text}`}>{read.value.text || t.textEmpty}</p>
        : <p role="alert">{read.kind === "notFound" ? t.textGone : t.textFailed}</p>}
    </>}
  </section>;
}
