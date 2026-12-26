"use client";

// PODUDARNOST-IZUZIMANJE: the teacher leaves a source out of the share with a mandatory reason and may take it back,
// again with a reason. Nothing is removed: the report stays, and the student reads the same record.
import { Button, Select, TextArea } from "@ductura/ui";
import { useState } from "react";

import type { SimilarityExclusion, SimilarityExclusionReason } from "../../../../../../src/client/work-similarity";
import { exclusionText } from "../report-exclusions/messages.hr";
import { actorLabel, checkText, reasonLabel, reasonOptions } from "../report-exclusions/model";
import type { ActionOutcome } from "../report-exclusions/port";
import { similarityMessages as t } from "./messages.hr";
import styles from "./similarity.module.css";

const FAILED: Record<Exclude<ActionOutcome, "ok">, string> = {
  signedOut: exclusionText.signedOut, notFound: t.gone, forbidden: exclusionText.forbidden, conflict: t.conflict,
  invalid: exclusionText.invalid, unavailable: exclusionText.failed, unconfirmed: exclusionText.unconfirmed,
};
const TEXT = { empty: exclusionText.needText, tooLong: exclusionText.tooLong, badChars: exclusionText.badChars } as const;
const when = (iso: string) => new Intl.DateTimeFormat("hr-HR", { dateStyle: "short", timeZone: "Europe/Zagreb" }).format(new Date(iso));

/** A button that opens the reason and sends it. After "ok" and "conflict" the report is read again and says what changed. */
function Reasoned({ open, label, confirm, textLabel, hint, withReason, send }: {
  open: string; label: string; confirm: string; textLabel: string; hint?: string; withReason: boolean;
  send: (reason: SimilarityExclusionReason, text: string) => Promise<ActionOutcome>;
}) {
  const [shown, setShown] = useState(false);
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => { setShown(false); setReason(""); setText(""); setError(null); };
  if (!shown) return <button type="button" className={styles.act} aria-label={label} onClick={() => setShown(true)}>{open}</button>;
  const submit = async () => {
    const check = checkText(text);
    if (withReason && reason === "") return setError(exclusionText.needReason);
    if (!check.ok) return setError(TEXT[check.error]);
    setBusy(true);
    setError(null);
    const outcome = await send(reason as SimilarityExclusionReason, check.text);
    setBusy(false);
    if (outcome === "ok" || outcome === "conflict") close(); else setError(FAILED[outcome]);
  };
  return <div role="group" aria-label={label} className={styles.reason}>
    {hint !== undefined && <p className={styles.quiet}>{hint}</p>}
    {withReason && <Select label={t.reasonLabel} placeholder={t.reasonPlaceholder} value={reason} options={reasonOptions} busy={busy}
      onChange={(event) => setReason(event.currentTarget.value)} />}
    <TextArea label={textLabel} hint={t.textHint} value={text} busy={busy} onChange={(event) => setText(event.currentTarget.value)} />
    {error !== null && <p role="alert" className={styles.problem}>{error}</p>}
    <p><Button disabled={busy} onClick={() => void submit()}>{confirm}</Button> <Button tone="secondary" disabled={busy} onClick={close}>{t.cancel}</Button></p>
  </div>;
}

export const ExcludeSource = ({ title, onExclude }: { title: string; onExclude: (reason: SimilarityExclusionReason, text: string) => Promise<ActionOutcome> }) =>
  <Reasoned open={t.exclude} label={`${t.exclude}: ${title}`} confirm={t.excludeConfirm} textLabel={t.textLabel} hint={t.excludeHint} withReason send={onExclude} />;

const Why = ({ one }: { one: SimilarityExclusion }) =>
  <p><strong>{reasonLabel(one.reason)}.</strong> {one.text} <small>{actorLabel(one.excludedBy)}, {when(one.excludedAt)}</small></p>;

/** The record: what is out now with the reason, and under it what was out before. Nothing is drawn while it is empty. */
export function ExcludedSources({ exclusions, chosen, onSource, onRestore }: {
  exclusions: readonly SimilarityExclusion[]; chosen: string | null; onSource: (id: string) => void;
  /** null: the reader is the student, who only reads. */
  onRestore: ((exclusionId: string, text: string) => Promise<ActionOutcome>) | null;
}) {
  if (exclusions.length === 0) return null;
  const now = exclusions.filter(({ restoration }) => restoration === null);
  const before = exclusions.filter(({ restoration }) => restoration !== null);
  return <section className={styles.excluded} aria-labelledby="podudarnost-izuzeti" data-similarity-excluded="">
    <h2 id="podudarnost-izuzeti">{t.excluded} <span>{now.length}</span></h2>
    {now.length > 0 && <>
      <p className={styles.quiet}>{t.excludedNote}</p>
      <ul>{now.map((one) => <li key={one.exclusionId}>
        <button type="button" className={styles.act} aria-pressed={chosen === one.source.id} onClick={() => onSource(one.source.id)}>{one.source.title}</button>
        <Why one={one} />
        {onRestore !== null && <Reasoned open={t.restore} label={`${t.restore}: ${one.source.title}`} confirm={t.restoreConfirm} textLabel={t.restoreLabel}
          withReason={false} send={(_, text) => onRestore(one.exclusionId, text)} />}
      </li>)}</ul></>}
    {before.length > 0 && <details><summary>{t.history} ({before.length})</summary>
      <ul>{before.map((one) => <li key={one.exclusionId}><strong>{one.source.title}</strong><Why one={one} />
        {one.restoration !== null && <p>{t.restored(actorLabel(one.restoration.restoredBy), when(one.restoration.restoredAt), one.restoration.text)}</p>}</li>)}</ul></details>}
  </section>;
}
