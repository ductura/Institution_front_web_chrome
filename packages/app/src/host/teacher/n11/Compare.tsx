"use client";

import { useEffect, useState } from "react";
import { Card, LinkArrow, PageFrame, PageState } from "@ductura/ui";

import { comparisonFrom, pinReplay } from "../../shared/replay-entry/entry";
import { ComparisonReader } from "./ComparisonReader";
import { goToSignIn } from "../../../../../../src/client/api";
import {
  countWords, currentLine, defaultFrom, diffRows, hasChanges, loadComparison, loadVersions, olderChoices, optionLabel, submittedVersions,
  type N11Compare, type N11Port, type N11Version, type N11Versions,
} from "./model";
import { n11Messages as text } from "./messages.hr";
import { Kv, workPageStyles as styles } from "../../shared/work-page/WorkPage";
import stack from "../work/card-stack.module.css";
import { useRegion } from "../../settings/region/use-region";
import { useTaskCrumb } from "../n06/task-context";

function Result({ port, documentId, from, to, signInHref }: { port: N11Port; documentId: string; from: number; to: number; signInHref: string }) {
  const [read, setRead] = useState<N11Compare | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void loadComparison(port, documentId, from, to).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(signInHref);
      setRead(next);
    });
    return () => { live = false; };
  }, [port, documentId, from, to, attempt, signInHref]);

  if (read === null || read.kind === "signedOut") return <PageState kind="loading" label={text.loadingComparison} />;
  if (read.kind !== "ready") {
    return <PageState kind="error" text={read.kind === "notFound" ? text.notFound : text.compareError} retryLabel={text.retry} onRetry={() => setAttempt((n) => n + 1)} />;
  }
  const { added, removed } = countWords(read.blocks);
  return (
    <Card level={2} title={text.resultTitle}>
      <div className={stack.stack}>
        <Kv label={text.addedLabel}>{text.words(added)}</Kv>
        <Kv label={text.removedLabel}>{text.words(removed)}</Kv>
        <p className="meta">{text.wordsNote}</p>
        {!hasChanges(read.blocks) && <p className="note" role="status">{text.noChanges}</p>}
        <ComparisonReader rows={diffRows(read.blocks)} from={from} to={to} paper={`sheet ${styles.paper} ${styles.cmp}`} />
      </div>
    </Card>
  );
}

function Picker({ port, documentId, submitted, replayHref, signInHref }: {
  port: N11Port; documentId: string; submitted: readonly N11Version[]; replayHref: string; signInHref: string;
}) {
  const [from, setFrom] = useState(() => {
    const earlier = typeof window === "undefined" ? null : comparisonFrom(window.location.search);
    return olderChoices(submitted).some(v => v.revision === earlier) ? earlier : defaultFrom(submitted);
  });
  const region = useRegion("hr");
  const newest = submitted[0];
  if (newest === undefined || from === null) {
    return <PageState kind="empty" text={text.empty} action={<a href={pinReplay(replayHref, newest?.revision)}>{text.emptyAction}<LinkArrow /></a>} />;
  }
  return (
    <>
      <Card level={2} title={text.pickTitle}>
        <div className={stack.stack}>
          <p><b>{currentLine(newest, region)}</b></p>
          <a href={pinReplay(replayHref, newest.revision) + "&ranija=" + from}>{text.replayLatest}</a>
          <div className="field" style={{ maxWidth: 460 }}>
            <label htmlFor="f-cmp">{text.selectLabel}</label>
            <select className="input" id="f-cmp" aria-describedby="f-cmp-hint" value={from} onChange={(e) => setFrom(Number(e.currentTarget.value))}>
              {olderChoices(submitted).map((v) => <option key={v.revision} value={v.revision}>{optionLabel(v, region)}</option>)}
            </select>
            <span className="meta" id="f-cmp-hint">{text.selectHint}</span>
          </div>
        </div>
      </Card>
      <Result key={`${from}:${newest.revision}`} port={port} documentId={documentId} from={from} to={newest.revision} signInHref={signInHref} />
    </>
  );
}

/**
 * N-11 "Usporedba verzija" (WEB-2160): the newest submitted version against one chosen older submitted version,
 * the previous one by default. Counts in words, no colour, no threshold. A failed read says so with a button.
 */
export default function N11Compare({ port, documentId, replayHref, signInHref, workHref = signInHref }: { port: N11Port; documentId: string; replayHref: string; signInHref: string; workHref?: string }) {
  const [read, setRead] = useState<N11Versions | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void loadVersions(port, documentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(signInHref);
      setRead(next);
    });
    return () => { live = false; };
  }, [port, documentId, attempt, signInHref]);

  // F4-NAS-R12: the student, the kind of work and the assignment's title above the comparison.
  const crumb = useTaskCrumb(documentId);
  const pending = read === null || read.kind === "signedOut";
  return (
    <PageFrame title={text.title} lede={crumb} back={{ href: workHref, label: text.backToWork }}>
      {pending && <PageState kind="loading" label={text.loadingVersions} />}
      {read?.kind === "unavailable" && <PageState kind="error" text={text.versionsError} retryLabel={text.retry} onRetry={() => setAttempt((n) => n + 1)} />}
      {read?.kind === "ready" && (
        <Picker key={documentId} port={port} documentId={documentId} submitted={submittedVersions(read.versions)} replayHref={replayHref} signInHref={signInHref} />
      )}
    </PageFrame>
  );
}
