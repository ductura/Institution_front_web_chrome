"use client";

import { TextArea } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { Files, Fold, Run, Sheet, ToolPage, Work, fill } from "../tool/Tool";
import styles from "../tool/tool.module.css";
import Katalog from "./Katalog";
import { izvoriMessages as t } from "./messages.hr";
import { LEKTA, MAX_FILE_MB, MAX_SOURCES, problemOf, runCheck, type Door, type Outcome, type Problem, type View } from "./model";

function problemText(problem: Problem): string {
  switch (problem.kind) {
    case "noWork": return t.problem.noWork;
    case "noSources": return t.problem.noSources;
    case "tooMany": return fill(t.problem.tooMany, { max: MAX_SOURCES });
    case "unsupported": return fill(t.problem.unsupported, { name: problem.fileName });
    case "tooBig": return fill(t.problem.tooBig, { name: problem.fileName, mb: MAX_FILE_MB });
  }
}

function Result({ view }: { view: View }) {
  return (
    <Sheet title={t.result.heading}>
      <p>{fill(t.result.compared, { names: view.sources.join(", "), scanned: view.scanned })}</p>
      <h3>{t.result.overlapHeading}</h3>
      {view.overlap.length === 0 ? <p className={styles.say}>{t.result.overlapNone}</p> : (
        <ul className={styles.found}>
          {view.overlap.map((row) => (
            <li key={row.paragraph}>
              <strong>{fill(t.result.paragraph, { n: row.paragraph })}</strong>
              <mark>„{row.excerpt}…”</mark>
              <small>{fill(t.result.match, { file: row.fileName, count: row.count, sample: row.sample })}</small>
            </li>
          ))}
        </ul>
      )}
      {view.marked > 0 ? <p className={styles.say}>{fill(t.result.marked, { count: view.marked })}</p> : null}
      <h3>{t.result.missingHeading}</h3>
      {view.claimsChecked === 0 ? <p className={styles.say}>{t.result.noClaims}</p> : view.missing.length === 0 ? <p className={styles.say}>{t.result.missingNone}</p> : (
        <>
          <ul className={styles.plain}>
            {view.missing.map((row) => (
              <li key={`${row.paragraph}|${row.claim}`}>{fill(t.result.claimLine, { n: row.paragraph, claim: row.claim, kind: t.kinds[row.kind] })}</li>
            ))}
          </ul>
          {view.missingTotal > view.missing.length ? <p>{fill(t.result.more, { shown: view.missing.length, total: view.missingTotal })}</p> : null}
        </>
      )}
      {view.found.length > 0 ? (
        <Fold className={styles.checks} name={fill(t.result.foundSummary, { count: view.claimsChecked - view.missingTotal })}>
          <ul className={styles.found}>
            {view.found.map((row) => (
              <li key={`${row.paragraph}|${row.claim}`}>
                {fill(t.result.claimLine, { n: row.paragraph, claim: row.claim, kind: t.kinds[row.kind] })}
                <ul>
                  {row.places.map((p) => (
                    <li key={p.fileName}>{p.context === null ? fill(t.result.foundPlaceBare, { file: p.fileName }) : fill(t.result.foundPlace, { file: p.fileName, context: p.context })}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
      <p className={styles.end}>{t.note}</p>
    </Sheet>
  );
}

type State = { phase: "idle" } | { phase: "problem"; problem: Problem } | { phase: "running" } | { phase: "stopped" } | { phase: "outcome"; outcome: Outcome };

/**
 * WEB-LEKTA-IZVORI: the student's work against the sources they used, by Lekta's own comparison (verbatim word
 * sequences and the numbers and labels of the work). Files are read in this browser only, in Lekta's worker where there
 * is one; the result lives in this page's state and is gone when the page closes. Nothing is sent and nothing is stored.
 */
export default function IzvoriPage({ title = t.title, toolsHref, door = LEKTA }: { title?: string; toolsHref?: string; door?: Door }) {
  const [workFile, setWorkFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [sources, setSources] = useState<File[]>([]);
  const [state, setState] = useState<State>({ phase: "idle" });
  const run = useRef(0);

  // A check still running when the page closes is stopped, so nothing keeps reading the files.
  useEffect(() => () => { run.current += 1; door.cancel(); }, [door]);

  // A new choice drops the shown result; a check still running on the old files is stopped, not left reading them.
  const changed = () => {
    run.current += 1;
    if (state.phase === "running") door.cancel();
    setState({ phase: "idle" });
  };
  const start = async () => {
    const problem = problemOf({ file: workFile, text }, sources);
    if (problem !== null) { setState({ phase: "problem", problem }); return; }
    const mine = ++run.current;
    setState({ phase: "running" });
    const outcome = await runCheck({ file: workFile, text }, sources, door, () => run.current === mine);
    if (outcome !== null && run.current === mine) setState({ phase: "outcome", outcome });
  };
  const stop = () => { run.current += 1; door.cancel(); setState({ phase: "stopped" }); };

  const status = state.phase === "problem" ? problemText(state.problem)
    : state.phase === "running" ? t.running
    : state.phase === "stopped" ? t.stopped
    : state.phase === "outcome" && state.outcome.status !== "done" ? t.outcome[state.outcome.status] : "";

  return (
    <ToolPage title={title} text={t} toolsHref={toolsHref}>
      <Work kind="sources" form={
        <>
          <div>
            <h2>{t.work.heading}</h2>
            <Files name="work" text={t.work.file} accept=".docx,.txt,.md" onFiles={(files) => { setWorkFile(files[0] ?? null); changed(); }} />
            <TextArea data-not-kept label={t.work.text} name="work-text" value={text} rows={5} hint={t.work.textHint} onChange={(e) => { setText(e.target.value); changed(); }} />
          </div>
          <div>
            <h2>{t.sources.heading}</h2>
            <Files name="sources" text={t.sources.file} hint={fill(t.sources.hint, { max: MAX_SOURCES, mb: MAX_FILE_MB })} accept=".docx,.txt,.md" multiple
              onFiles={(files) => { setSources(files); changed(); }} />
          </div>
          <Run text={t.run} busy={state.phase === "running"} onRun={() => void start()} stop={t.stop} onStop={stop} status={status} />
          <p className={styles.private}>{t.privacy}</p>
        </>
      }>
        {state.phase === "outcome" && state.outcome.status === "done" ? <Result view={state.outcome.view} /> : null}
      </Work>
      <div className={styles.catalogue}><Katalog /></div>
    </ToolPage>
  );
}
