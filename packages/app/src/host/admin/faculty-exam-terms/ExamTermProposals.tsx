"use client";

import { Button, Dialog, LinkArrow, Notice } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { rangeText } from "../../editor/left/faculty-exam-terms";
import { useHost } from "../../context";
import { Outcome, type Said } from "../../shared/outcome/Outcome";
import { useKeptRead } from "../../shared/outcome/use-kept-read";
import { KIND_LABEL, type TermsCall } from "./model";
import styles from "./terms.module.css";
import { proposalMessages as t } from "./messages.hr";
import { confirmProposal, readProposals, rejectProposal, groupedHash, hostOf, type Decision, type Proposal } from "./proposals";

const realCall = (): TermsCall => createApi();
const why = (d: Exclude<Decision, { kind: "done" }>) => (d.kind === "gone" ? t.gone : d.kind === "conflict" ? t.conflict : d.kind === "denied" ? t.denied : d.kind === "signedOut" ? t.signedOut : t.failed);

/** The pending proposals with their source and its SHA-256; both decisions stand for the whole faculty, so each asks first. */
export function ExamTermProposals({ call = realCall }: { call?: () => TermsCall }) {
  const { base } = useHost();
  const load = useCallback(() => readProposals(call()), [call]);
  const { read: list, rereadFailed, reload, settle, isSettled } = useKeptRead(load);
  const [asking, setAsking] = useState<{ readonly p: Proposal; readonly to: "confirm" | "reject" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [outcome, setOutcome] = useState<Said | null>(null);
  const working = useRef(false);
  useEffect(() => { if (list.kind === "signedOut") goToSignIn(appHref(base, "/ustanova/postavke-fakulteta")); }, [list, base]);

  /** One decision at a time; the list is re-read after any answer, so what is shown is what the server holds. */
  const decide = async (p: Proposal, run: (c: TermsCall, id: string) => Promise<Decision>, success: string) => {
    if (working.current) return;
    working.current = true;
    setBusy(p.proposalId); setProblem(undefined); setOutcome(null);
    const d = await run(call(), p.proposalId);
    working.current = false;
    setBusy(null);
    if (d.kind === "done") { setAsking(null); setOutcome({ text: success }); settle(p.proposalId); reload(); return; }
    if (d.kind === "gone") { setAsking(null); setOutcome({ text: t.gone, bad: true }); settle(p.proposalId); reload(); return; }
    if (d.kind === "signedOut") { goToSignIn(appHref(base, "/ustanova/postavke-fakulteta")); return; }
    setProblem(why(d));
  };

  const ask = (p: Proposal, to: "confirm" | "reject") => { setProblem(undefined); setOutcome(null); setAsking({ p, to }); };
  const period = (p: Proposal) => rangeText(p.startsOn, p.endsOn, "hr");

  const content = () => {
    if (list.kind === "loading") return <p role="status">{t.loading}</p>;
    if (list.kind !== "ready") {
      return (
        <div data-exam-term-proposals="error" className={styles.form}>
          <Notice tone="warn">{list.kind === "denied" ? t.denied : list.kind === "signedOut" ? t.signedOut : t.unavailable}</Notice>
          {list.kind === "unavailable" && <Button tone="secondary" onClick={reload}>{t.retry}</Button>}
        </div>
      );
    }
    return (
      <div data-exam-term-proposals={list.proposals.length === 0 ? "empty" : "ready"} className={styles.form}>
        <p>{t.lead}</p>
        {rereadFailed && (
          <>
            <Notice tone="warn">{t.rereadFailed}</Notice>
            <Button tone="secondary" onClick={reload}>{t.retry}</Button>
          </>
        )}
        {list.proposals.length === 0 ? <p>{t.empty}</p> : (
          <ul className={styles.rows}>
            {list.proposals.map((p) => (
              <li key={p.proposalId} data-proposal={p.proposalId} className={styles.row}>
                <div className={styles.main}>
                <p className={styles.title}><strong>{p.name}</strong>, {KIND_LABEL.hr[p.kind]}{p.granularity === "written_window" && <>, {t.writtenWindow}</>}</p>
                <dl className={styles.facts}>
                  <dt>{t.period}</dt><dd>{period(p)}</dd>
                  {p.partOf !== null && <><dt>{t.partOf}</dt><dd>{p.partOf.name}</dd></>}
                  {p.scopeNote !== null && <><dt>{t.scope}</dt><dd>{p.scopeNote}</dd></>}
                  <dt>{t.source}</dt><dd><a href={p.sourceUrl} title={p.sourceUrl} rel="noopener noreferrer" target="_blank">{hostOf(p.sourceUrl)}<LinkArrow external /></a></dd>
                  <dt>{t.sha}</dt><dd><code title={p.sourceSha256}>{groupedHash(p.sourceSha256)}</code></dd>
                  <dt>{t.tool}</dt><dd>{p.tool}</dd>
                </dl>
                </div>
                {!isSettled(p.proposalId) && <div className={styles.actions}>
                <Button disabled={busy !== null} aria-label={t.confirmAria(p.name)} onClick={() => ask(p, "confirm")}>{t.confirm}</Button>
                <Button tone="secondary" disabled={busy !== null} aria-label={t.rejectAria(p.name)} onClick={() => ask(p, "reject")}>{t.reject}</Button>
                </div>}
              </li>
            ))}
          </ul>
        )}
        <Dialog open={asking !== null} title={asking?.to === "confirm" ? t.confirmTitle : t.rejectTitle} dismissible={busy === null} error={problem} onClose={() => setAsking(null)}
          actions={<>
            <Button tone="secondary" onClick={() => { if (busy === null) setAsking(null); }} aria-disabled={busy !== null || undefined}>{asking?.to === "confirm" ? t.confirmCancel : t.rejectCancel}</Button>
            <Button busy={busy !== null} onClick={() => {
              if (asking?.to === "confirm") void decide(asking.p, confirmProposal, t.confirmed(asking.p.name));
              else if (asking !== null) void decide(asking.p, rejectProposal, t.rejected(asking.p.name));
            }}>{busy !== null ? t.saving : asking?.to === "confirm" ? t.confirmConfirm : t.rejectConfirm}</Button>
          </>}>
          <p>{asking === null ? "" : asking.to === "confirm" ? t.confirmBody(asking.p.name, period(asking.p)) : t.rejectBody(asking.p.name)}</p>
        </Dialog>
      </div>
    );
  };
  return <><Outcome said={outcome} />{content()}</>;
}
