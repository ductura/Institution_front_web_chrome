"use client";

// OC-49: how the work came about, beside the rubric. The same "Ukratko" the summary page shows, from the same reads, so the
// numbers are the same and each moment leads into the replay. Facts only: nothing here is compared with a level or counted
// into points, and the AI declaration is a way to read it, not a criterion. Read only once it is on screen (a closed tool
// group reads nothing), because the server records a teacher's read of a summary.
import { LinkArrow } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { workFrameMessages as frame } from "../../n06/messages.hr";
import { useAiRule } from "../../n06/use-ai-rule";
import Glimpse from "../../n10/Glimpse";
import { loadSummary, versionLines, type N10Port, type N10Read } from "../../n10/model";
import { sentMarks } from "../../work-overview/useSent";
import { briefHr as t } from "./brief.messages.hr";
import styles from "./ProcessBrief.module.css";

export type ProcessBriefProps = {
  readonly documentId: string;
  readonly summaryHref: string;
  /** The page with what the student handed in, the AI declaration among it. */
  readonly receiptHref: string;
  readonly replayHref: string | null;
  readonly assignmentId: string | null;
  /** Comment threads of the work; undefined while they are read, null when they cannot be. */
  readonly comments: number | null | undefined;
  /** What the AI declaration states, in the words used beside the criteria; null when it cannot be read. */
  readonly statement: (documentId: string) => Promise<string | null>;
  /** The page's own reader of the summary, bound to its session. */
  readonly port: Pick<N10Port, "summary" | "details" | "versions">;
};

export default function ProcessBrief({ documentId, summaryHref, receiptHref, replayHref, assignmentId, comments, statement, port }: ProcessBriefProps) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [read, setRead] = useState<N10Read | null>(null);
  const [said, setSaid] = useState<string | null | undefined>(undefined);
  const rule = useAiRule(seen ? assignmentId : null);

  useEffect(() => {
    const node = box.current;
    if (node === null || seen) return;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const watch = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); });
    watch.observe(node);
    return () => watch.disconnect();
  }, [seen]);

  useEffect(() => {
    if (!seen) return;
    let live = true;
    setRead(null);
    // Only the three reads the digest is made of; the student's notes and the faculty's figures stay on their page.
    void loadSummary({ summary: port.summary, details: port.details, versions: port.versions }, documentId)
      .then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [seen, port, documentId]);

  useEffect(() => {
    if (!seen) return;
    let live = true;
    setSaid(undefined);
    void statement(documentId).then((next) => { if (live) setSaid(next); });
    return () => { live = false; };
  }, [seen, statement, documentId]);

  // The cards above count the versions, each at its time, so here stand only the versions they leave out.
  const sent = read?.kind === "ready" && read.versions !== null ? versionLines(read.versions).length : null;
  const onCards = read?.kind === "ready" && read.versions !== null ? sentMarks(read.versions).length : 0;
  const settled = read !== null && read.kind !== "signedOut";
  const about = settled && <ul className={styles.about}>
    {read.kind === "ready" ? <li>{t.sessions(read.summary.sessions.count)}</li> : read.kind !== "empty" && <li>{t.notRecorded.sessions}</li>}
    {sent !== null ? sent !== onCards || sent === 0 ? <li>{t.versions(sent)}</li> : null : read.kind !== "empty" && <li>{t.notRecorded.versions}</li>}
    {comments !== undefined && <li>{comments === null ? t.notRecorded.comments : t.comments(comments)}</li>}
    {said !== undefined && <li>{said === null ? t.notRecorded.statement : t.statement(said)}</li>}
    {rule && <li>{frame.aiRule[rule]}</li>}
  </ul>;

  return (
    <div ref={box} className={styles.brief} data-process-brief="">
      {read?.kind === "ready"
        ? <Glimpse summary={read.summary} details={read.details} versions={read.versions} replayHref={replayHref} page={summaryHref} from="work" about={about} />
        : <><p className="note" role="status">{read === null || read.kind === "signedOut" ? t.loading : read.kind === "empty" ? t.empty : t.unavailable}</p>{about}</>}
      <p className={styles.links}>
        <a href={summaryHref}>{t.summary}<LinkArrow /></a>
        <a href={receiptHref}>{t.declaration}<LinkArrow /></a>
      </p>
    </div>
  );
}
