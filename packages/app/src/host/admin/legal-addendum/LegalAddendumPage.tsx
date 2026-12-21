"use client";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";
import { Button, Card, DataTable, Details, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useStepUp } from "../../auth/StepUp";
import { useHost } from "../../context";
import type { Read } from "../../institution/reads";
import { useRegion } from "../../settings/region/use-region";
import { useTableVisit } from "../../shared/useTableVisit";
import styles from "./addendum.module.css";
import { legalAddendumMessages as t } from "./messages.hr";
import { EMPTY_DRAFT, LANGUAGES, waits, type Draft, type Proposal } from "./model";
import ProposalForm, { fill } from "./ProposalForm";
import { readAddendum, sendProposal, type Addendum, type AddendumVersion, type SendProblem } from "./read";

export const LEGAL_ADDENDUM_PATH = "/ustanova/pravni-dodatak";

/** /ustanova/pravni-dodatak: what is in force per language, every version with its state, and a new proposal. */
export default function LegalAddendumPage() {
  const { base } = useHost();
  const { date } = useRegion("hr");
  const tableVisit = useTableVisit("legal-addendum");
  const stepUp = useStepUp();
  const [read, setRead] = useState<Read<Addendum> | { kind: "loading" }>({ kind: "loading" });
  const [stale, setStale] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [sent, setSent] = useState<number | null>(null);
  const [problem, setProblem] = useState<SendProblem | null>(null);
  const reload = () => setAttempt((count) => count + 1);

  useEffect(() => {
    let active = true;
    void readAddendum().then((next) => {
      if (!active) return;
      setStale(next.kind !== "ok");
      // A failed refresh keeps the list on screen, and with it the form and its text.
      setRead((now) => (next.kind !== "ok" && now.kind === "ok" ? now : next));
    });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    if (read.kind === "signedOut") goToSignIn(appHref(base, LEGAL_ADDENDUM_PATH));
  }, [read.kind, base]);

  if (read.kind === "loading") return <Card title={t.title} level={2}><p role="status">{t.loading}</p></Card>;
  if (read.kind !== "ok") {
    return (
      <Card title={t.title} level={2}>
        <p role="alert">{t[read.kind]}</p>
        {read.kind === "unavailable" && <Button onClick={() => { setRead({ kind: "loading" }); reload(); }}>{t.retry}</Button>}
      </Card>
    );
  }

  const send = async (proposal: Proposal) => {
    setSent(null);
    setProblem(null);
    const answer = await sendProposal(proposal, stepUp.confirm);
    if (answer.kind === "sent") {
      setSent(answer.version);
      setDraft(EMPTY_DRAFT);
    } else setProblem(answer.kind);
    if (answer.kind === "sent" || answer.kind === "conflict" || answer.kind === "unavailable") reload();
  };
  const { current, versions } = read.value;
  const day = (iso: string | null) => (iso === null ? t.none : date(iso));
  const columns: DataTableColumn<AddendumVersion>[] = [
    { id: "version", header: t.colVersion, rowHeader: true, sortValue: (row) => row.version, cell: (row) => fill(t.currentVersion, { language: t.language[row.language], version: String(row.version) }) },
    { id: "state", header: t.colState, sortValue: (row) => t.state[row.status], cell: (row) => t.state[row.status] },
    { id: "proposed", header: t.colProposedAt, sortValue: (row) => row.proposedAt, cell: (row) => date(row.proposedAt) },
    { id: "effective", header: t.colEffectiveAt, sortValue: (row) => row.effectiveAt, cell: (row) => date(row.effectiveAt) },
    { id: "decided", header: t.colDecidedAt, sortValue: (row) => row.decidedAt ?? "", cell: (row) => day(row.decidedAt) },
    { id: "inForce", header: t.colInForceAt, sortValue: (row) => row.inForceAt ?? "", cell: (row) => day(row.inForceAt) },
  ];

  return (
    <div className={styles.stack}>
      {stepUp.dialog}
      {LANGUAGES.map((language) => {
        const addendum = current[language];
        return (
          <Card key={language} title={`${t.currentTitle}: ${t.language[language]}`} level={2}>
            {addendum === null ? <p>{t.currentNone}</p> : (
              <>
                <p>{fill(t.currentVersion, { language: t.language[language], version: String(addendum.version) })}. {fill(t.currentSince, { date: date(addendum.inForceAt) })}</p>
                <Details summary={t.showText}><p className={styles.text} lang={language}>{addendum.content}</p></Details>
              </>
            )}
          </Card>
        );
      })}
      <Card title={t.versionsTitle} level={2}>
        {stale && <p role="alert">{t.stale} <Button tone="quiet" onClick={reload}>{t.retry}</Button></p>}
        <DataTable {...tableVisit} summaryColumn="state" searchText={(row) => `${t.language[row.language]} ${row.version} ${t.state[row.status]}`}
          caption={t.versionsCaption} columns={columns} rows={versions} rowKey={(row) => row.id} empty={t.empty} />
      </Card>
      <ProposalForm draft={draft} onDraft={setDraft} waiting={waits(versions, draft.language)} onSend={send} />
      {sent !== null && <p role="status">{fill(t.sent, { version: String(sent) })}</p>}
      {problem !== null && <p role="alert">{t.problem[problem]}{problem === "enrol" && <> <a href={appHref(base, "/profil")}>{t.profile}</a></>}</p>}
    </div>
  );
}
