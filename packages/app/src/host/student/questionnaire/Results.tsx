"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { RouteLoading } from "@ductura/ui";

import { goToSignIn, type createApi } from "@/client/api";
import { LoadAlert } from "../../states/States";
import look from "../look/look.module.css";
import styles from "./QuestionnairePage.module.css";
import { questionnaireText as all } from "./messages.hr";
import { readResults, type ResultsRead, type Totals } from "./read";

const t = all.results;
type Api = ReturnType<typeof createApi>;

/** 2026-12-05 reads as "5. 12. 2026."; the day is the server's, so no time zone moves it. */
export const day = (iso: string) => { const [y, m, d] = iso.split("-"); return `${Number(d)}. ${Number(m)}. ${y}.`; };
const number = (value: number) => value.toLocaleString("hr-HR", { maximumFractionDigits: 2 });

/** The number is the result; the line under it only shows its share of `of`, the answers to the question. */
function Counts({ rows, of }: { rows: readonly { readonly key: string; readonly label: string; readonly count: number }[]; of: number | null }) {
  return (
    <dl className={styles.counts}>
      {rows.map((row) => (
        <div key={row.key}>
          <dt>{row.label}</dt>
          {/* Set on the element, as the page's policy takes no style attribute. */}
          <dd>{row.count}<i aria-hidden="true" ref={(line) => { line?.style.setProperty("width", `${of ? (row.count / of) * 100 : 0}%`); }} /></dd>
        </div>
      ))}
    </dl>
  );
}

function Question({ q }: { q: Totals }) {
  const line = (text: string) => <p className={styles.hint}>{text}</p>;
  let body: ReactNode = null;
  if (q.kind === "single" || q.kind === "multiple") {
    body = q.options === null ? line(t.countsHidden) : <Counts of={q.answerCount} rows={q.options.map((o) => ({ key: o.code, label: o.label, count: o.count }))} />;
  } else if (q.kind === "scale") {
    body = (
      <>
        {q.steps === null ? line(t.countsHidden) : <Counts of={q.answerCount} rows={q.steps.map((s) => ({ key: String(s.value), label: String(s.value), count: s.count }))} />}
        {line(q.mean === null ? t.meanHidden : t.mean.replace("{value}", number(q.mean)))}
      </>
    );
  } else if (q.kind === "number") {
    body = line(q.mean === null ? t.meanHidden : t.mean.replace("{value}", number(q.mean)));
  } else {
    body = line(t.textHidden);
  }
  return (
    <div className={styles.question} data-testid="total">
      <h3 className={styles.ask}><b aria-hidden="true">{q.order}.</b><span className={look.sr}>{q.order}. </span>{q.text}</h3>
      {line(q.answerCount === null ? t.answersHidden : t.answers.replace("{n}", String(q.answerCount)))}
      {body}
    </div>
  );
}

/** The published totals of one questionnaire, exactly as the server gives them; nothing is computed here. */
export function ResultsView({ id, title, call, here, onClose, onGone }: {
  id: string; title: string; call: () => Api; here: string; onClose: () => void; onGone: () => void;
}) {
  const [read, setRead] = useState<ResultsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void readResults(call(), id).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "notFound") { onGone(); return; }
      setRead(result);
    });
    return () => { live = false; };
    // `call`, `here` and `onGone` are stable per visit; the attempt and the id are what ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, id]);

  // The results open where the cover stood, so the focus follows them.
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus(); }, []);
  return (
    <div>
      <h2 ref={head} tabIndex={-1} className={styles.title} aria-label={t.heading.replace("{title}", title)}>{title}</h2>
      {read === null || read.kind === "signedOut" || read.kind === "notFound" ? <RouteLoading label={t.loading} />
        : read.kind === "unavailable" ? <LoadAlert body={t.unavailable} retry={{ label: all.retry, onRetry: () => { setRead(null); setAttempt((n) => n + 1); } }} />
          : (
            <>
              <p className={styles.lead}>{t.published.replace("{date}", day(read.results.publishedOn))}</p>
              <p className={styles.lead}>{t.sheets.replace("{n}", String(read.results.responseCount))}</p>
              {[...read.results.questions].sort((a, b) => a.order - b.order).map((q) => <Question key={q.id} q={q} />)}
            </>
          )}
      <button type="button" className={`${look.link} ${styles.edit}`} onClick={onClose}>{t.close}</button>
    </div>
  );
}
