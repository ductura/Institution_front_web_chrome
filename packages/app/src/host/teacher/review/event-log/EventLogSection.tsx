"use client";

import { Button, DataTable, Skeleton, type DataTableColumn } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import { WorkPanel } from "../../../shared/work-page/WorkPage";
import { eventLogMessages as t } from "./messages.hr";
import { useRegion } from "../../../settings/region/use-region";
import { checkEventLog, visibleRows, type EventLog, type EventLogState, type EventRow, type Note } from "./model";
import { readEventLog, type EventLogCall } from "./read";

/**
 * "Zapisnik događaja" in "Pregled rada" (NF-NAS-4): the recorded events of one work in their order, each with the
 * minutes the student's device wrote, what it was attributed to and its number of steps, and the state of the
 * record's chain as recomputed in this browser. "Provjereno" is said only when the chain holds and the signed
 * receipt of the submission signs exactly this head. A broken or unreadable chain is said as a fact about the
 * record, never about the student. Loading, an error and an empty record are different states.
 */
export default function EventLogSection({ documentId, call = readEventLog }: { documentId: string; call?: EventLogCall }) {
  const region = useRegion("hr");
  const [state, setState] = useState<EventLogState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void call(documentId)
      .then(async (read): Promise<EventLogState> => (read.kind === "ready" ? { kind: "ready", log: await checkEventLog(documentId, read, undefined, region) } : read))
      .then((next) => { if (active) setState(next); }, () => { if (active) setState({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [call, documentId, attempt, region]);
  return <EventLogView state={state} onRetry={() => setAttempt((n) => n + 1)} />;
}

const COLUMNS: readonly DataTableColumn<EventRow>[] = [
  { id: "sequence", header: t.colEvent, cell: (row) => row.sequence, rowHeader: true, numeric: true },
  { id: "time", header: t.colTime, cell: (row) => row.time },
  { id: "kind", header: t.colKind, cell: (row) => row.kind },
  { id: "steps", header: t.colSteps, cell: (row) => row.steps, numeric: true },
];

/** The chain line and, when the chain holds, the signature line: what was recomputed and what it showed. */
function statusLines(log: EventLog): string[] {
  const { chain, signature } = log;
  if (chain.kind === "broken") return [t.chainBrokenAt(chain.event, chain.segment), t.noJudgement];
  if (chain.kind === "otherDocument") return [t.chainOtherDocument];
  if (chain.kind === "head") return [t.chainHead, t.noJudgement];
  if (chain.kind === "unavailable") return [t.chainUnavailable];
  if (signature?.kind === "verified") return [t.verified, t.keysNote];
  const second = signature === null || signature.kind === "unavailable" ? t.signatureUnavailable
    : signature.kind === "none" ? t.signatureNone
    : signature.kind === "withheld" ? t.signatureWithheld
    : signature.kind === "failed" ? t.signatureFailed
    : signature.kind === "otherHead" && signature.segment !== null ? t.signatureOtherHeadAt(signature.segment)
    : t.signatureOtherHead;
  return [t.chainIntact, second];
}

function noteText(note: Note): string {
  if (note.kind === "gap") return t.gap(note.from, note.to);
  if (note.kind === "regression") return t.regression(note.from);
  return t.documentBreak(note.event);
}

export function EventLogView({ state, onRetry }: { state: EventLogState; onRetry: () => void }) {
  const [pages, setPages] = useState(1);
  const log = state.kind === "ready" ? state.log : null;
  const rows = useMemo(() => log?.rows ?? [], [log]);
  const shown = visibleRows(rows, pages);
  const verified = log !== null && log.chain.kind === "intact" && log.signature?.kind === "verified";
  return (
    <WorkPanel id="event-log-h" title={t.title} level={2} busy={state.kind === "loading"}>
      <div data-part="event-log" data-state={state.kind} data-chain={log?.chain.kind} data-signature={log?.signature?.kind} data-verified={verified ? "" : undefined}>
        <p className="note">{t.intro}</p>
        <p><b>{t.notProof}</b></p>
        {state.kind === "loading" ? <Skeleton label={t.loading} />
          : state.kind === "signedOut" ? <p role="alert">{t.signedOut}</p>
          : state.kind === "withheld" ? <p className="note" role="status">{t.withheld}</p>
          : state.kind === "unavailable" ? <>
            <p className="note" role="alert">{t.unavailable}</p>
            <Button onClick={onRetry}>{t.retry}</Button>
          </>
          : log !== null && <>
            <div role="status" data-chain-status>
              {statusLines(log).map((line, i) => (i === 0 ? <p key={i}><b>{line}</b></p> : <p key={i} className="meta">{line}</p>))}
            </div>
            {log.notes.length > 0 && <ul data-notes>{log.notes.map((note, i) => <li key={i}>{noteText(note)}</li>)}</ul>}
            {rows.length === 0 ? log.chain.kind === "intact" && <p className="note">{t.empty}</p>
              : <>
                <DataTable caption={t.caption(shown.length, rows.length)} columns={COLUMNS} rows={shown} rowKey={(row) => row.id} empty={t.empty} />
                {shown.length < rows.length && <Button tone="secondary" onClick={() => setPages((n) => n + 1)}>{t.more}</Button>}
              </>}
          </>}
      </div>
    </WorkPanel>
  );
}
