"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { listProofs, readProofImage, type SourceProof } from "@/client/source-proofs";
import { OglIcon, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import type { BibSource, CitePlace } from "../bibliography/student/bibliography-model";
import { evidenceRows, readDismissed, writeDismissed, type ProofsBySource } from "./evidence";
import { claimEvidenceHr as t } from "./messages.hr";
import styles from "../bibliography/student/StudentBibliography.module.css";

/** E11: each citation beside the proof from its page. A missing proof is a check to look at or set aside, not a block. */
export function ClaimEvidence({ documentId, assignmentId, sources, places, onJump }: {
  documentId: string; assignmentId: string; sources: readonly BibSource[]; places: readonly CitePlace[];
  onJump: (place: CitePlace) => void;
}) {
  const [proofs, setProofs] = useState<ProofsBySource | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [shown, setShown] = useState<{ key: string; url: string; page: string } | null>(null);
  const [dismissed, setDismissed] = useState(() => readDismissed(documentId));
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown.url); }, [shown]);

  const rows = useMemo(() => (proofs ? evidenceRows(places, proofs) : []), [places, proofs]);
  const open = rows.filter((row) => !dismissed.has(row.key));
  const label = new Map(sources.map((s) => [s.id, s.label]));

  const load = async () => {
    setBusy(true);
    const ids = [...new Set(places.map((p) => p.sourceId))];
    const read = await Promise.all(ids.map(async (id) => {
      const answer = await listProofs(assignmentId, id).catch(() => null);
      return [id, answer?.kind === "ok" ? answer.proofs : null] as const;
    }));
    if (!alive.current) return;
    setProofs(new Map(read));
    setBusy(false);
  };
  const show = async (key: string, proof: SourceProof) => {
    setMessage("");
    const answer = await readProofImage(proof, assignmentId, proof.sourceId).catch(() => null);
    if (!alive.current) return;
    if (answer?.kind !== "ok") return setMessage(t.imageFailed);
    setShown({ key, url: URL.createObjectURL(answer.image), page: proof.page });
  };
  const keep = (next: ReadonlySet<string>) => {
    setDismissed(next);
    setMessage(writeDismissed(documentId, next) ? "" : t.notSaved);
  };
  const buttons = (key: string, list: readonly SourceProof[]) => list.map((proof) =>
    <button key={proof.id} type="button" className={o.quiet} onClick={() => void show(key, proof)}>{t.show(proof.page)}</button>);

  if (places.length === 0) return <p className={o.note}>{t.none}</p>;
  return <div className={styles.content}>
    <div className={styles.row}>
      <button type="button" className={o.soft} disabled={busy} onClick={() => void load()}><OglIcon name="ListChecks" />{proofs ? t.again : t.run}</button>
      {rows.length > open.length && <button type="button" className={o.quiet} onClick={() => keep(new Set())}>{t.restore(rows.length - open.length)}</button>}
    </div>
    <p role="status" className={o.note}>{busy ? t.loading : message}</p>
    {open.length > 0 && <ul className={styles.list} aria-label={t.title}>
      {open.map(({ key, place, state, matches, others }) => <li key={key} className={styles.item}>
        <strong>{label.get(place.sourceId) ?? ""}</strong>
        <span>{place.sentence}</span>
        <span>{state === "proof" ? t.proof(place.page!) : state === "noProof" ? t.noProof(place.page!) : state === "noPage" ? t.noPage : t.unknown}</span>
        {others.length > 0 && state !== "proof" && <small>{t.others}</small>}
        <div className={styles.row}>
          {buttons(key, state === "proof" ? matches : others)}
          <button type="button" className={o.quiet} onClick={() => onJump(place)}>{t.jump}</button>
          {state !== "proof" && <button type="button" className={o.quiet} onClick={() => keep(new Set([...dismissed, key]))}>{t.dismiss}</button>}
        </div>
        {shown?.key === key && <img src={shown.url} alt={t.image(shown.page)} style={{ maxWidth: "100%", height: "auto" }} />}
      </li>)}
    </ul>}
  </div>;
}
