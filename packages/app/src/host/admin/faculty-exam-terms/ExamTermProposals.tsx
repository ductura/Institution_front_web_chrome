"use client";

import { Button, LinkArrow, Notice } from "@ductura/ui";
import { useEffect, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { rangeText } from "../../editor/left/faculty-exam-terms";
import { useHost } from "../../context";
import { useActionList } from "../../shared/actions/action-list";
import { ActionResult, ConfirmAction } from "../../shared/actions/ActionResult";
import type { AnyAnswer, Refusal, WriteOutcome } from "../../shared/actions/write-outcome";
import { KIND_LABEL, type TermsCall } from "./model";
import styles from "./terms.module.css";
import { proposalMessages as t } from "./messages.hr";
import { confirmProposal, readProposals, rejectProposal, groupedHash, hostOf, type Proposal } from "./proposals";

const realCall = (): TermsCall => createApi();
const PATH = "/ustanova/postavke-fakulteta";
const refused = ({ status }: Refusal) => (status === 404 ? t.gone : status === 409 ? t.conflict : undefined);

/** The pending proposals with their source and its SHA-256; both decisions stand for the whole faculty, so each asks first. */
export function ExamTermProposals({ call = realCall }: { call?: () => TermsCall }) {
  const { base } = useHost();
  const actions = useActionList(() => readProposals(call()));
  const { list, busy, refreshing, refresh } = actions;
  const [asking, setAsking] = useState<{ readonly p: Proposal; readonly to: "confirm" | "reject" } | null>(null);
  // Decided here, or already gone: until the list is read again its old row offers no decision.
  const [settled, setSettled] = useState<readonly string[]>([]);
  useEffect(() => { if (list.kind === "signedOut") goToSignIn(appHref(base, PATH)); }, [list, base]);

  const decide = async () => {
    if (asking === null) return null;
    const { p: { proposalId, name }, to } = asking;
    const out = await actions.act((): Promise<WriteOutcome<AnyAnswer>> => (to === "confirm" ? confirmProposal : rejectProposal)(call(), proposalId), {
      done: to === "confirm" ? t.confirmed(name) : t.rejected(name), unconfirmed: t.unconfirmed(name), refused,
    });
    if (out?.kind === "refused" && out.status === 401) goToSignIn(appHref(base, PATH));
    const gone = out?.kind === "refused" && out.status === 404;
    if (gone || out?.kind === "done") setSettled((ids) => [...ids, proposalId]);
    // Nothing is left to decide, so the answer belongs beside the refreshed list and not in the dialog.
    if (gone) { setAsking(null); return null; }
    return out;
  };

  const ask = (p: Proposal, to: "confirm" | "reject") => { actions.clear(); setAsking({ p, to }); };
  const period = (p: Proposal) => rangeText(p.startsOn, p.endsOn, "hr");

  const content = () => {
    if (list.kind === "loading") return <p role="status">{t.loading}</p>;
    if (list.kind !== "ok") {
      return (
        <div data-exam-term-proposals="error" className={styles.form}>
          <Notice tone="warn">{list.kind === "denied" ? t.denied : list.kind === "signedOut" ? t.signedOut : t.unavailable}</Notice>
          {list.kind === "unavailable" && <Button tone="secondary" onClick={() => void refresh()}>{t.retry}</Button>}
        </div>
      );
    }
    return (
      <div data-exam-term-proposals={list.value.length === 0 ? "empty" : "ready"} className={styles.form}>
        <p>{t.lead}</p>
        {list.value.length === 0 ? <p>{t.empty}</p> : (
          <ul className={styles.rows}>
            {list.value.map((p) => (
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
                {!(settled.includes(p.proposalId) && (list.stale || refreshing)) && <div className={styles.actions}>
                <Button disabled={busy} aria-label={t.confirmAria(p.name)} onClick={() => ask(p, "confirm")}>{t.confirm}</Button>
                <Button tone="secondary" disabled={busy} aria-label={t.rejectAria(p.name)} onClick={() => ask(p, "reject")}>{t.reject}</Button>
                </div>}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };
  return (
    <>
      <ActionResult actions={actions} hold={asking !== null} />
      {content()}
      <ConfirmAction actions={actions} open={asking !== null} title={asking?.to === "confirm" ? t.confirmTitle : t.rejectTitle}
        confirmLabel={asking?.to === "confirm" ? t.confirmConfirm : t.rejectConfirm} cancelLabel={asking?.to === "reject" ? t.rejectCancel : undefined} onConfirm={decide} refused={refused} onClose={() => setAsking(null)}>
        <p>{asking === null ? "" : asking.to === "confirm" ? t.confirmBody(asking.p.name, period(asking.p)) : t.rejectBody(asking.p.name)}</p>
      </ConfirmAction>
    </>
  );
}
