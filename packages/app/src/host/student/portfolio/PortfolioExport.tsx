"use client";

import { useEffect, useState } from "react";

import { LoadAlert } from "../../states/States";
import { goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import PdfExport from "../../editor/export/PdfExport";
import SubmissionPackage from "../submission-package/SubmissionPackage";
import { loadPortfolio, submittedDate, type PortfolioPort, type PortfolioView } from "./model";
import look from "../look/look.module.css";
import styles from "./PortfolioExport.module.css";
import { portfolioText as t } from "./messages.hr";

/**
 * "Izvoz za portfelj" (WEB-1807; M10.11): per submitted version the PDF (work.export-pdf.get) and the package
 * (student.submission-package-link.post, then student.submission-package.get), existing routes only.
 * `here` is the path of the page the component is mounted on: after sign-in the student comes back there.
 */
export default function PortfolioExport({ port, here }: { port: PortfolioPort; here: string }) {
  const { base } = useHost();
  const [view, setView] = useState<PortfolioView | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setView(null);
    void loadPortfolio(port).then((next) => { if (active) setView(next); });
    return () => { active = false; };
  }, [port, attempt]);

  useEffect(() => {
    if (view?.kind === "signedOut") goToSignIn(appHref(base, here));
  }, [view, base, here]);

  return (
    <section className={styles.export} aria-labelledby="portfolio-title">
      <h2 id="portfolio-title">{t.title}</h2>
      <p className={look.quiet}>{t.lead}</p>
      {view === null ? <p role="status">{t.loading}</p> : null}
      {view?.kind === "empty" ? <p>{t.empty}</p> : null}
      {view?.kind === "signedOut" ? <p role="alert">{t.signedOut}</p> : null}
      {view?.kind === "unavailable" ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} /> : null}
      {view?.kind === "ready" ? (
        <ul>
          {view.entries.map((e) => (
            <li key={e.submissionId}>
              <h3>{e.title}</h3>
              <p className={look.quiet}>{t.submittedOn(submittedDate(e.submittedAt))}</p>
              {e.courseEnded ? <p className={look.quiet}>{t.courseEnded}</p> : null}
              <div className={styles.ways}>
                <div>
                  <h4>{t.pdfHeading}</h4>
                  <PdfExport assignmentId={e.assignmentId} version={{ documentId: e.documentId, versionId: e.versionId, title: e.title }} here={here} />
                </div>
                <div>
                  <h4>{t.packageHeading}</h4>
                  <p>{t.packageLead}</p>
                  <SubmissionPackage assignmentId={e.assignmentId} submissionId={e.submissionId} kind="package" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
