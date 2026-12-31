"use client";

// NTE-RS-1 "Sažetak rada na jednoj stranici" at the top of the work's summary page (N-10): five figures (words, time,
// sources, Lekta, record) with a small picture each (Daniel 24. 12. 2026.); what each one is and is not stands behind
// "Što brojke znače", in full.
import { Button, ListRow, ListRows, Tag } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { duration, sessionsCount, type SummaryDetails } from "../n10/model";
import { indicatorNotes as meaning } from "../../shared/work-review/indicator-notes.hr";
import { explanationId } from "./links";
import GlanceRow, { type GlanceLinks } from "./Glance";
import styles from "./glance.module.css";
import { digestOf, digestText, glanceOf } from "./model";
import type { ContextRead, DocumentRead, WorkDigestPort } from "./port";
import { workDigestMessages as t } from "./messages.hr";

type Copy = "idle" | "copied" | "failed";

export default function WorkDigest({ port, documentId, summary, details, plain = false, links }: {
  port: WorkDigestPort; documentId: string; summary: ProcessSummaryV1; details: SummaryDetails | null;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  /** Where a figure is explained on the page, when the page has such a place. */
  links?: GlanceLinks;
}) {
  const [doc, setDoc] = useState<DocumentRead | null>(null);
  const [context, setContext] = useState<ContextRead | null>(null);
  const [copy, setCopy] = useState<Copy>("idle");
  useEffect(() => {
    let live = true;
    setDoc(null);
    setContext(null);
    void port.document(documentId).then((next) => { if (live) setDoc(next); }, () => { if (live) setDoc({ kind: "unavailable" }); });
    void port.context(documentId).then((next) => { if (live) setContext(next); },
      () => { if (live) setContext({ range: null, receipt: undefined }); });
    return () => { live = false; };
  }, [port, documentId]);

  const loading = doc === null || context === null;
  const read = useMemo(() => {
    if (doc === null || context === null) return null;
    const input = { document: doc.kind === "ready" ? doc.document : null, summary, details, range: context.range, receipt: context.receipt };
    return { rows: digestOf(input), glance: glanceOf(input) };
  }, [doc, context, summary, details]);
  const rows = read?.rows ?? null;

  const onCopy = () => {
    if (rows === null) return;
    const clip = globalThis.navigator?.clipboard;
    if (clip === undefined) { setCopy("failed"); return; }
    clip.writeText(`${t.heading}\n\n${digestText(rows)}`).then(() => setCopy("copied"), () => setCopy("failed"));
  };

  return (
    <section className={plain ? styles.plain : `panel ${styles.card}`} aria-labelledby="sazetak-rada-h" data-work-digest="" data-state={loading ? "loading" : "ready"}>
      <h2 id="sazetak-rada-h" className="visually-hidden">{t.heading}</h2>
      {read === null || rows === null ? <p className="meta" role="status">{t.loading}</p> : <>
        <GlanceRow links={links} glance={read.glance} time={details === null ? null : duration(details.activeEditingMinutes)} sessions={sessionsCount(summary.sessions.count)} />
        <details className={styles.more}>
          <summary>{t.meaning}</summary>
          <div>
            <p className="meta">{t.intro}{details !== null && ` ${t.derived}`}</p>
            <ListRows label={t.meaning}>{rows.map((row) => (
              <ListRow key={row.id} name={t.title[row.id]} status={<Tag>{row.value ?? t.unavailable}</Tag>}
                meta={<span id={explanationId(row.id)}>{row.detail === null ? row.explain : `${row.detail} ${row.explain}`}
                  {row.value !== null && <> <span data-meaning={row.id}>{meaning[row.id]}</span></>}</span>} />
            ))}</ListRows>
            <Button tone="secondary" size="small" onClick={onCopy}>{t.copy}</Button>
            <p className="meta" role="status">{copy === "copied" ? t.copied : copy === "failed" ? t.copyFailed : ""}</p>
          </div>
        </details>
      </>}
    </section>
  );
}
