"use client";

import { Notice, PageFrame } from "@ductura/ui";
import { useCallback, useContext, useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";
import { appHref, homeHref } from "@/components/index";

import { messagesHr as app } from "../../../../../locales/hr.ts";
import { HostContext } from "../context";
import { ListSkeleton } from "../states/ListSkeleton";
import { LookPage } from "../student/look/Look";
import studentLook from "../student/look/look.module.css";
import { DeniedState, LoadAlert } from "../states/States";

import { readCatalogue, type CatalogueState } from "./api/read";
import { runAnalysis, type AnalysisRequest, type AnalysisRunState } from "./api/run";
import { ChooseAnalysis } from "./choose/ChooseAnalysis";
import type { Dataset } from "./choose/build-request";
import { DatasetLoader } from "./dataset/DatasetLoader";
import { DatasetSheet } from "./dataset/DatasetSheet";
import { Act, StudentLook, useStudentLook } from "./look";
import look from "./look.module.css";
import { analysisPageMessages as t } from "./messages.hr";
import styles from "./analysis-page.module.css";
import { ResultView } from "./result/ResultView";
import { SamplePicker } from "./samples/SamplePicker";

export type Step = "dataset" | "analysis" | "result";
export const STEPS: readonly Step[] = ["dataset", "analysis", "result"];

/** Whether a step may be entered: the analysis needs a set, the result needs a calculation that was started. Pure. */
export function canEnter(step: Step, dataset: Dataset | null, run: AnalysisRunState | null): boolean {
  if (step === "dataset") return true;
  if (step === "analysis") return dataset !== null;
  return dataset !== null && run !== null;
}

export type AnalysisPageProps = {
  /** Reading the catalogue and running a calculation; the real routes by default, a stand-in in tests. */
  read?: () => Promise<Exclude<CatalogueState, { kind: "loading" }>>;
  run?: (request: AnalysisRequest) => Promise<Exclude<AnalysisRunState, { kind: "loading" }>>;
};

/**
 * WEB-V15-STRANICA: "Statistička analiza" in three steps (set, analysis, result) put together from the parts of the
 * folders `dataset`, `samples`, `choose` and `result`. The set lives only in this component's state and is sent only in
 * the body of a calculation; nothing is written in the browser. A switched-off function (404) is shown as a notice, not
 * as an error.
 */
export function AnalysisPage(props: AnalysisPageProps) {
  const student = useContext(HostContext)?.role === "student";
  return <StudentLook.Provider value={student}><Analysis {...props} /></StudentLook.Provider>;
}

function Analysis({ read = () => readCatalogue(), run = (request) => runAnalysis(request) }: AnalysisPageProps) {
  const host = useContext(HostContext);
  const student = useStudentLook();
  const [catalogue, setCatalogue] = useState<CatalogueState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step>("dataset");
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [result, setResult] = useState<AnalysisRunState | null>(null);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [toastOpen, setToastOpen] = useState(false);
  const lastRequest = useRef<AnalysisRequest | null>(null);
  const generation = useRef(0);
  // A sample replaces the set, so the loader (which keeps its own preview) starts over with a new key.
  const [loaderKey, setLoaderKey] = useState(0);

  useEffect(() => {
    let live = true;
    setCatalogue({ kind: "loading" });
    void read().then((value) => {
      if (live) setCatalogue(value);
    });
    return () => {
      live = false;
    };
    // `read` is a fresh closure each render; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // 401: the page does not show an error, it goes to sign-in (AAI@EduHr) and comes back here.
  const signedOut = catalogue.kind === "signedOut";
  useEffect(() => {
    // NAZ-ULOGE-ADRESE: back to this page's own address (each role has its own); the host leads the old one by role.
    if (signedOut) goToSignIn(appHref(host?.base ?? "", host?.page.path ?? "/"));
  }, [signedOut, host]);

  const forget = useCallback(() => {
    generation.current += 1;
    lastRequest.current = null;
    setResult(null);
  }, []);
  const load = (next: Dataset) => {
    forget();
    setDataset(next);
    setStep("dataset");
  };
  const go = (target: Step) => {
    if (canEnter(target, dataset, result)) setStep(target);
  };
  const calculate = (request: AnalysisRequest) => {
    const mine = ++generation.current;
    lastRequest.current = request;
    setResult({ kind: "loading" });
    setStep("result");
    void run(request).then((value) => {
      if (mine === generation.current) setResult(value);
    });
  };

  if (catalogue.kind === "loading") return <Frame>{student ? <div className={studentLook.state}><ListSkeleton label={t.loading} /></div> : <p role="status">{t.loading}</p>}</Frame>;
  if (catalogue.kind === "off") {
    return <Frame>{student ? <div className={studentLook.state}><p><strong>{t.off}</strong></p><p className={studentLook.quiet}>{t.offBody}</p></div> : <Notice tone="info"><strong>{t.off}</strong> {t.offBody}</Notice>}</Frame>;
  }
  if (catalogue.kind === "signedOut") return <Frame>{student ? <div className={studentLook.state}><ListSkeleton label={t.loading} /></div> : <p role="status">{t.loading}</p>}</Frame>;
  if (catalogue.kind === "denied") {
    return (
      <section className="page">
        <DeniedState title={app.access.deniedTitle} backLabel={app.access.backToOwn} backHref={appHref(host?.base ?? "", homeHref(host?.role ?? null))} />
      </section>
    );
  }
  if (catalogue.kind !== "ready") {
    return (
      <Frame>
        <LoadAlert
          body={catalogue.kind === "unavailable" ? t.unavailable : t.failed}
          retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }}
        />
      </Frame>
    );
  }

  const index = STEPS.indexOf(step);
  const steps = (
    <ol className={student ? look.steps : styles.steps} aria-label={t.stepsLabel}>
      {STEPS.map((entry, i) => (
        <li key={entry} aria-current={entry === step ? "step" : undefined} data-done={i < index || undefined}>{t.steps[entry]}</li>
      ))}
    </ol>
  );
  const loader = <DatasetLoader key={loaderKey} onLoaded={load} onCleared={() => { forget(); setDataset(null); }} />;
  const samples = <SamplePicker onLoaded={(next) => { setLoaderKey((n) => n + 1); load(next); }} />;
  const next = <Act main disabled={!canEnter("analysis", dataset, result)} onClick={() => go("analysis")}>{t.next}</Act>;
  const choose = dataset !== null && <ChooseAnalysis catalogue={catalogue.data} dataset={dataset} onChoose={calculate} onSelect={setPicked} />;
  const back = (target: Step) => <Act tone="ghost" onClick={() => { setPicked([]); go(target); }}>{t.back}</Act>;
  const outcome = result === null ? <p role="status">{t.needRun}</p>
    : <ResultView state={result} onToastOpen={setToastOpen} onRetry={lastRequest.current === null ? undefined : () => calculate(lastRequest.current!)} />;
  const again = <Act tone={student ? undefined : "ghost"} onClick={() => { forget(); setPicked([]); setStep("dataset"); }}>{t.newAnalysis}</Act>;
  return (
    <Frame className={toastOpen ? (student ? look.toastRoom : styles.toastRoom) : undefined}>
      {student ? <div className={look.stepsBox}>{steps}</div> : steps}
      <p className={student ? studentLook.sr : undefined}>{t.stepOf.replace("{n}", String(index + 1))}</p>
      {student ? step === "result" ? (
        <div className={look.result}>{outcome}<div className={look.next}>{again}{back("analysis")}</div></div>
      ) : (
        <div className={look.desk}>
          <div className={look.left}>{step === "dataset" ? <>{samples}{loader}</> : <div>{choose}<div className={look.next}>{back("dataset")}</div></div>}</div>
          <div>
            <DatasetSheet dataset={dataset} picked={picked} empty={t.needDataset} />
            {step === "dataset" ? <div className={look.next}>{next}</div> : null}
          </div>
        </div>
      ) : (
        <>
          {step === "dataset" && <>{loader}{samples}{dataset === null && <p role="status">{t.needDataset}</p>}{next}</>}
          {step === "analysis" && <>{choose}{back("dataset")}</>}
          {step === "result" && <>{outcome}{back("analysis")}{again}</>}
        </>
      )}
    </Frame>
  );
}

/** The page with the standing notice: the shared frame for a teacher, the look of the student pages for a student. */
function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  if (useStudentLook()) return <div className={className}><LookPage title={t.title} sub={t.notSaved}>{children}</LookPage></div>;
  return (
    <section className={className === undefined ? "page" : `page ${className}`}>
      <PageFrame title={t.title} lede={t.lead}>
        <Notice tone="info">{t.notSaved} ({t.inventedBadge})</Notice>
        {children}
      </PageFrame>
    </section>
  );
}

export default AnalysisPage;
