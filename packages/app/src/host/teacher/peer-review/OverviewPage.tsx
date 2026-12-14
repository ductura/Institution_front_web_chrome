"use client";

import { useCallback, useState } from "react";
import { PageFrame } from "@ductura/ui";

import { messagesHr as shell } from "../../../../../../locales/hr.ts";
import { DeniedState } from "../../states/States";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { teacherPeerReviewText as t } from "./messages.hr";
import { OverviewPanel } from "./OverviewPanel";
import type { RoundView } from "./read";
import { RoundPanel } from "./RoundPanel";
import styles from "./studio.module.css";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

/**
 * Teacher: "Recenzija među studentima" of one assignment (WEB-V19-RECENZIJA-NASTAVNIK, over peer-review.*).
 * The round panel and the overview read on their own, so a failed read of one says so without hiding the other;
 * the overview is read again whenever the round is. Entered from the task's card in N-01 by a link. `call` is for tests.
 */
export default function OverviewPage({ assignmentId, call = defaultCall, studio }: {
  assignmentId: string; call?: () => Api; studio?: { title?: string; back: () => void };
}) {
  const { base } = useHost();
  const here = appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/recenzija`);
  const [round, setRound] = useState<RoundView | null>(null);
  const [version, setVersion] = useState(0);
  const signedOut = useCallback(() => goToSignIn(here), [here]);
  const changed = useCallback(() => setVersion((n) => n + 1), []);
  const [denied, setDenied] = useState(false);
  const onDenied = useCallback(() => setDenied(true), []);
  const panels = <>
    <RoundPanel key={`round-${assignmentId}`} onRound={setRound} assignmentId={assignmentId} call={call} onSignedOut={signedOut} onDenied={onDenied} onChanged={changed} />
    <OverviewPanel key={`overview-${assignmentId}`} round={round} assignmentId={assignmentId} call={call} version={version} onSignedOut={signedOut} onDenied={onDenied} />
  </>;
  if (studio) return (
    <section className={styles.review} aria-label={t.title}>
      <header>
        <button type="button" onClick={studio.back} autoFocus>‹ Natrag u Studio</button>
        {studio.title && <span>{studio.title}</span>}
      </header>
      <div className={styles.content}>
        <h1>{t.title}</h1>
        {denied ? <p role="alert">{shell.access.deniedTitle}</p> : <>
          <p>{t.lead}</p>
          <div className={styles.panels}>{panels}</div>
          <button type="button" className={styles.refresh} onClick={changed}>Osvježi dodjele</button>
        </>}
      </div>
    </section>
  );
  if (denied) return <DeniedState title={shell.access.deniedTitle} backLabel={shell.access.backToOwn} backHref={appHref(base, "/nastavnik/moji-kolegiji")} />;
  return (
    <PageFrame title={t.title} lede={t.lead} back={{ href: appHref(base, "/nastavnik/moji-kolegiji"), label: t.back }}>
      {panels}
    </PageFrame>
  );
}
