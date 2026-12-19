"use client";

import { Button, Dialog, LinkArrow, Notice } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { rangeText } from "../../editor/left/faculty-exam-terms";
import { useHost } from "../../context";
import { KIND_LABEL, type TermsCall } from "./model";
import styles from "./terms.module.css";
import { proposalMessages as t } from "./messages.hr";
import { confirmProposal, readProposals, rejectProposal, groupedHash, hostOf, type Decision, type Proposal, type ProposalList } from "./proposals";

const realCall = () => createApi() as unknown as TermsCall;
const said = (d: Exclude<Decision, { kind: "done" }>) => (d.kind === "gone" ? t.gone : d.kind === "conflict" ? t.conflict : d.kind === "denied" ? t.denied : d.kind === "signedOut" ? t.signedOut : t.failed);

/** The pending proposals with their source and its SHA-256; confirm at once, reject only after the dialog. */
export function ExamTermProposals({ call = realCall }: { call?: () => TermsCall }) {
  const { base } = useHost();
  const [list, setList] = useState<ProposalList | null>(null);
  const [asking, setAsking] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [outcome, setOutcome] = useState<string | null>(null);
  const working = useRef(false);
  const load = useCallback(() => { setList(null); return readProposals(call()).then(setList); }, [call]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (list?.kind === "signedOut") goToSignIn(appHref(base, "/ustanova/postavke-fakulteta")); }, [list, base]);

  /** One decision at a time; the list is re-read after any answer, so what is shown is what the server holds. */
  const decide = async (p: Proposal, run: (c: TermsCall, id: string) => Promise<Decision>, success: string) => {
    if (working.current) return;
    working.current = true;
    setBusy(p.proposalId); setProblem(undefined); setOutcome(null);
    const d = await run(call(), p.proposalId);
    working.current = false;
    setBusy(null);
    if (d.kind === "done") { setAsking(null); setOutcome(success); await load(); return; }
    if (d.kind === "gone") { setAsking(null); setOutcome(t.gone); await load(); return; }
    if (d.kind === "signedOut") { goToSignIn(appHref(base, "/ustanova/postavke-fakulteta")); return; }
    if (asking !== null) setProblem(said(d)); else setOutcome(said(d));
  };

  if (list === null) return <p role="status">{t.loading}</p>;
  if (list.kind !== "ready") {
    return (
      <div data-exam-term-proposals="error" className={styles.form}>
        <Notice tone="warn">{list.kind === "denied" ? t.denied : list.kind === "signedOut" ? t.signedOut : t.unavailable}</Notice>
        {list.kind === "unavailable" && <Button tone="secondary" onClick={() => void load()}>{t.retry}</Button>}
      </div>
    );
  }
  return (
    <div data-exam-term-proposals={list.proposals.length === 0 ? "empty" : "ready"} className={styles.form}>
      <p>{t.lead}</p>
      {outcome !== null && <p role="status">{outcome}</p>}
      {list.proposals.length === 0 ? <p>{t.empty}</p> : (
        <ul className={styles.rows}>
          {list.proposals.map((p) => (
            <li key={p.proposalId} data-proposal={p.proposalId} className={styles.row}>
              <div className={styles.main}>
              <p className={styles.title}><strong>{p.name}</strong>, {KIND_LABEL.hr[p.kind]}{p.granularity === "written_window" && <>, {t.writtenWindow}</>}</p>
              <dl className={styles.facts}>
                <dt>{t.period}</dt><dd>{rangeText(p.startsOn, p.endsOn, "hr")}</dd>
                {p.partOf !== null && <><dt>{t.partOf}</dt><dd>{p.partOf.name}</dd></>}
                {p.scopeNote !== null && <><dt>{t.scope}</dt><dd>{p.scopeNote}</dd></>}
                <dt>{t.source}</dt><dd><a href={p.sourceUrl} title={p.sourceUrl} rel="noopener noreferrer" target="_blank">{hostOf(p.sourceUrl)}<LinkArrow external /></a></dd>
                <dt>{t.sha}</dt><dd><code title={p.sourceSha256}>{groupedHash(p.sourceSha256)}</code></dd>
                <dt>{t.tool}</dt><dd>{p.tool}</dd>
              </dl>
              </div>
              <div className={styles.actions}>
              <Button disabled={busy !== null} aria-label={t.confirmAria(p.name)} onClick={() => void decide(p, confirmProposal, t.confirmed(p.name))}>{t.confirm}</Button>
              <Button tone="secondary" disabled={busy !== null} aria-label={t.rejectAria(p.name)} onClick={() => { setProblem(undefined); setOutcome(null); setAsking(p); }}>{t.reject}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={asking !== null} title={t.rejectTitle} dismissible={busy === null} error={problem} onClose={() => setAsking(null)}
        actions={<>
          <Button tone="secondary" onClick={() => { if (busy === null) setAsking(null); }} aria-disabled={busy !== null || undefined}>{t.rejectCancel}</Button>
          <Button busy={busy !== null} onClick={() => { if (asking !== null) void decide(asking, rejectProposal, t.rejected(asking.name)); }}>{busy !== null ? t.saving : t.rejectConfirm}</Button>
        </>}>
        <p>{asking === null ? "" : t.rejectBody(asking.name)}</p>
      </Dialog>
    </div>
  );
}
