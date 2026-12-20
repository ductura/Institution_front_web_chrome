"use client";

import { Button, DataTable, Details, Skeleton, type DataTableColumn } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import { useRegion } from "../../../settings/region/use-region";
import { WorkPanel } from "../../n07/WorkPage";
import { rhythmMessages as t } from "./messages.hr";
import { gapsText, rowsOf, visibleRows, type RhythmRow, type RhythmState } from "./model";
import { readRhythm, type RhythmCall } from "./read";

/**
 * "Ritam unosa" in "Pregled rada" (NF5-Q4-RITAM-PREGLED; NF-5 answer 4; C13, Daniel 29. 11. 2026.): the raw rhythm
 * of typing of one work for the teacher the route already lets read it. Each recorded burst is a row: when it was
 * recorded, how many gaps it has and the gaps in milliseconds. Nothing is computed from the gaps, nothing is
 * marked, and the section draws no conclusion about the student. Loading, an error and "nothing recorded" are three
 * different states, never one for another.
 */
export default function RhythmSection({ documentId, call = readRhythm }: { documentId: string; call?: RhythmCall }) {
  const [state, setState] = useState<RhythmState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void call(documentId).then((read) => { if (active) setState(read); }, () => { if (active) setState({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [call, documentId, attempt]);
  return <RhythmView state={state} onRetry={() => setAttempt((n) => n + 1)} />;
}

const COLUMNS: readonly DataTableColumn<RhythmRow>[] = [
  { id: "at", header: t.colAt, cell: (row) => row.at, rowHeader: true },
  { id: "count", header: t.colCount, cell: (row) => row.count, numeric: true },
  { id: "gaps", header: t.colGaps, cell: (row) => (
    <Details summary={t.gapsSummary(row.count)}>
      <p aria-label={t.gapsLabel} data-gaps>{gapsText(row.gaps)}</p>
    </Details>
  ) },
];

export function RhythmView({ state, onRetry }: { state: RhythmState; onRetry: () => void }) {
  const region = useRegion("hr");
  const [pages, setPages] = useState(1);
  const rows = useMemo(() => (state.kind === "ready" ? rowsOf(state.bursts, region) : []), [state, region]);
  const shown = visibleRows(rows, pages);
  return (
    <WorkPanel id="rhythm-h" title={t.title} level={2} busy={state.kind === "loading"}>
      <div data-part="rhythm" data-state={state.kind}>
        <p className="note">{t.intro}</p>
        <p><b>{t.notProof}</b></p>
        <p className="meta">{t.kept}</p>
        {state.kind === "loading" ? <Skeleton label={t.loading} />
          : state.kind === "signedOut" ? <p role="alert">{t.signedOut}</p>
          : state.kind === "unavailable" ? <>
            <p className="note" role="alert">{t.unavailable}</p>
            <Button onClick={onRetry}>{t.retry}</Button>
          </>
          : rows.length === 0 ? <p className="note">{t.empty}</p>
          : <>
            <p className="meta">{t.part}</p>
            <DataTable caption={t.caption(shown.length, rows.length)} columns={COLUMNS} rows={shown} rowKey={(row) => row.id} empty={t.empty} />
            {shown.length < rows.length && <Button tone="secondary" onClick={() => setPages((n) => n + 1)}>{t.more}</Button>}
          </>}
      </div>
    </WorkPanel>
  );
}
