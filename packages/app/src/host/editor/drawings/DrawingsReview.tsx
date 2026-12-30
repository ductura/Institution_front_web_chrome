"use client";

// WEB-PRILOG-CRTEZ-VERZIJE: the drawings read-only for the mentor (N-07 "Što je student predao", teacher.work-drawings.get).
import { Card, PageState } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { DrawingItem } from "./DrawingItem";
import type { Save } from "./download";
import styles from "./drawings.module.css";
import { drawingsHr as t } from "./messages.hr";
import { liveMentorPort, type ListRead, type MentorPort } from "./port";

export function MentorDrawings({ assignmentId, studentId, onSignedOut, port: given, save }: {
  assignmentId: string; studentId: string; onSignedOut: () => void; port?: MentorPort; save?: Save;
}) {
  const port = useMemo(() => given ?? liveMentorPort(), [given]);
  const [read, setRead] = useState<ListRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void port.list(assignmentId, studentId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [port, assignmentId, studentId, attempt]);
  useEffect(() => { if (read?.kind === "signedOut") onSignedOut(); }, [read, onSignedOut]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return (
    <Card title={t.mentorTitle} level={2}>
      {read === null ? <PageState kind="loading" label={t.loading} />
        : read.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={retry} />
        : read.kind === "signedOut" ? <p className="note" role="status">{t.signedOut}</p>
        : read.kind === "notFound" ? <p className="note" role="status">{t.notFound}</p>
        : read.drawings.length === 0 ? <p className="note">{t.emptyReadOnly}</p>
        : <ul className={styles.list} aria-label={t.mentorTitle}>
          {read.drawings.map((d) => <DrawingItem key={JSON.stringify([assignmentId, studentId, d.drawingId])} drawing={d} file={port.file} preview={port.preview} onSignedOut={onSignedOut} look="page" save={save} />)}
        </ul>}
    </Card>
  );
}
