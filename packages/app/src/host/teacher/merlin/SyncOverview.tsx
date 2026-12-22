"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@ductura/ui";
import { merlinSyncMessages as text } from "./sync.messages.hr";
import { syncLine, type SyncRead } from "./sync";

/** NTE-MER-1: the exports of one assignment and why a failed one failed; an unread list is an error, never "empty". */
export function SyncOverview({ assignmentId, read, refreshKey = 0 }: {
  assignmentId: string;
  read: (assignmentId: string) => Promise<SyncRead>;
  /** Changes when a package was requested or finished, so the list is read again. */
  refreshKey?: number;
}) {
  const [state, setState] = useState<SyncRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState(null);
    void read(assignmentId).then((answer) => { if (live) setState(answer); }, () => { if (live) setState({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [assignmentId, refreshKey, attempt]);

  if (state?.kind === "session-expired") return null;
  return (
    <Card level={2} title={text.title}>
      <div data-testid="merlin-sync">
        {state === null ? <p className="note" role="status">{text.loading}</p>
          : state.kind === "unavailable" ? (
            <div className="banner" role="alert">
              <p>{text.unavailable}</p>
              <div className="acts"><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></div>
            </div>
          ) : state.kind === "not_found" ? <p className="banner" role="alert">{text.notFound}</p>
          : state.items.length === 0 ? <p className="note">{text.empty}</p>
          : (
            <>
              <p className="meta">{text.note}</p>
              <ul>
                {state.items.map((item) => {
                  const line = syncLine(item);
                  return <li key={item.packageId} role={line.tone === "alert" ? "alert" : undefined}>{line.text}</li>;
                })}
              </ul>
            </>
          )}
      </div>
    </Card>
  );
}
