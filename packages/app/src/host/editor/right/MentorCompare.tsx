"use client";

// ED-CIJELI D01/D34/D36 (mentor3.js:111-129 m3in, mentor2.js compare): what the Mentor card's toolbar opens.
// The student opens the sample's "Usporedba predaja" (ED-OGL-26). The teacher has one "Usporedi s …" dialog (the sent versions
// against the newest one, the shared VersionComparison in mode "with") and "Pregled runde" with the counts the host could really read. A count
// the host cannot read is null and the dialog says "nedostupno" (never a guess).
import { Button } from "@ductura/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { CompareWithDialog, SubmissionComparisonDialogs, type RoundSummary } from "../../../../../../src/components/editor/diff/SubmissionComparisonDialogs.tsx";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { comparisonHr as t } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import { SubmissionCompareDialog } from "../compare/LazySubmissionCompareDialog";

type Mode = "with" | "round" | "submissions" | null;

export type MentorCompareProps = {
  documentId: string;
  /** The student's assignment, to tell a submission still waiting for its receipt. */
  assignmentId?: string;
  /** The page of the replay, for a work with fewer than two sent versions. */
  replayHref: string;
  /** Only the teacher has a round to review; the number is the round of the work (1 when the server gives none). */
  round?: { number: number; summary?: RoundSummary; openComments?: () => void; openOrigin?: () => void; sendBack?: () => void };
};

/** The card's `compare` slot, the `onRound` handler and the dialogs they open. */
export function useMentorCompare({ documentId, assignmentId, replayHref, round }: MentorCompareProps): {
  compare: ReactNode; onRound: (() => void) | undefined; dialogs: ReactNode;
} {
  const [mode, setMode] = useState<Mode>(null);
  useEffect(() => {
    if (round !== undefined || !documentId) return;
    const search = new URLSearchParams(window.location.search);
    if (search.get("usporedi") !== "1" || search.has("povijest")) return;
    requestPanel("work");
    setMode("with");
    // Consume this return once, so changing panels does not reopen the comparison.
    search.delete("usporedi");
    const rest = search.toString();
    try { window.history.replaceState(window.history.state, "", window.location.pathname + (rest ? "?" + rest : "") + window.location.hash); } catch { /* still open */ }
  }, [documentId, round]);
  // Built at the call, not here: this renders on the server too, where createApi() has no address.
  const client = useMemo((): ComparisonApi => (id, input) => createApi()(id, input), []);
  const common = { client, documentId, replayHref };
  const close = () => setMode(null);
  return {
    compare: <Button size="dense" tone="secondary" onClick={() => setMode("with")}>{round ? t.compareWith : t.submissions}</Button>,
    onRound: round ? () => setMode("round") : undefined,
    dialogs: <>
      {mode === "with" && (round
        ? <CompareWithDialog {...common} title={t.compareWith} onClose={close} />
        : <SubmissionCompareDialog {...common} assignmentId={assignmentId} onClose={close} />)}
      {(mode === "round" || mode === "submissions") && (
        <SubmissionComparisonDialogs {...common} mode={mode} onClose={close} onCompare={() => setMode("submissions")} round={round} />)}
    </>,
  };
}
