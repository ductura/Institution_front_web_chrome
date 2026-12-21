"use client";

// NTE-RS-1 "Sažetak rada na jednoj stranici" at the top of the work's summary page (N-10): five rows (words, time,
// sources, Lekta, record), each with its value, one line of detail and the explanation of what it is and is not.
// The rows follow the list-row rule (redci, ne kartice); the value is a tag beside the name, never a colour alone.
import { Button, ListRow, ListRows, SectionPanel, Tag } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import type { SummaryDetails } from "../n10/model";
import { digestOf, digestText } from "./model";
import type { ContextRead, DocumentRead, WorkDigestPort } from "./port";
import { workDigestMessages as t } from "./messages.hr";

type Copy = "idle" | "copied" | "failed";

export default function WorkDigest({ port, documentId, summary, details }: {
  port: WorkDigestPort; documentId: string; summary: ProcessSummaryV1; details: SummaryDetails | null;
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
  const rows = useMemo(() => (doc === null || context === null ? null : digestOf({
    document: doc.kind === "ready" ? doc.document : null, summary, details, range: context.range, receipt: context.receipt,
  })), [doc, context, summary, details]);

  const onCopy = () => {
    if (rows === null) return;
    const clip = globalThis.navigator?.clipboard;
    if (clip === undefined) { setCopy("failed"); return; }
    clip.writeText(`${t.heading}\n\n${digestText(rows)}`).then(() => setCopy("copied"), () => setCopy("failed"));
  };

  return (
    <div data-work-digest="" data-state={loading ? "loading" : "ready"}>
      <SectionPanel title={t.heading}>
        <p className="meta">{t.intro}</p>
        {rows === null ? <p className="meta" role="status">{t.loading}</p> : (
          <ListRows label={t.listLabel}>{rows.map((row) => (
            <ListRow key={row.id} name={t.title[row.id]} status={<Tag>{row.value ?? t.unavailable}</Tag>}
              meta={row.detail === null ? row.explain : `${row.detail} ${row.explain}`} />
          ))}</ListRows>
        )}
        <div>
          <Button tone="secondary" size="small" onClick={onCopy} disabled={rows === null}>{t.copy}</Button>
          <p className="meta" role="status">{copy === "copied" ? t.copied : copy === "failed" ? t.copyFailed : ""}</p>
        </div>
      </SectionPanel>
    </div>
  );
}
