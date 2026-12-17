"use client";

// ED-CIJELI D01/D34/D36 (mentor3.js:111-129 m3in, mentor2.js compare): what the Mentor card's toolbar opens.
// One "Usporedi s …" dialog (the sent versions against the newest one, the shared VersionComparison in
// mode "with") and, for the teacher, "Pregled runde" with the counts the host could really read. A count
// the host cannot read is null and the dialog says "nedostupno" (never a guess).
import { Button, Dialog } from "@ductura/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { VersionComparison } from "../../../../../../src/components/editor/diff/VersionComparison.tsx";
import { SubmissionComparisonDialogs, type RoundSummary } from "../../../../../../src/components/editor/diff/SubmissionComparisonDialogs.tsx";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { comparisonHr as t } from "../../../../../../src/components/editor/diff/messages.hr.ts";

type Mode = "with" | "round" | "submissions" | null;

export type MentorCompareProps = {
  documentId: string;
  /** The page of the replay, for a work with fewer than two sent versions. */
  replayHref: string;
  /** Only the teacher has a round to review; the number is the round of the work (1 when the server gives none). */
  round?: { number: number; summary?: RoundSummary; openComments?: () => void; openOrigin?: () => void; sendBack?: () => void };
};

/** The card's `compare` slot, the `onRound` handler and the dialogs they open. */
export function useMentorCompare({ documentId, replayHref, round }: MentorCompareProps): {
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
  const client = useMemo(() => ((...args: Parameters<ComparisonApi>) => createApi()(...args)) as unknown as ComparisonApi, []);
  const common = { client, documentId, replayHref };
  const close = () => setMode(null);
  return {
    compare: <Button size="dense" tone="secondary" onClick={() => setMode("with")}>{t.compareWith}</Button>,
    onRound: round ? () => setMode("round") : undefined,
    dialogs: <>
      {mode === "with" && (
        <Dialog open title={t.compareWith} onClose={close} actions={<Button tone="quiet" onClick={close}>{t.close}</Button>}>
          <VersionComparison {...common} mode="with" />
        </Dialog>)}
      {(mode === "round" || mode === "submissions") && (
        <SubmissionComparisonDialogs {...common} mode={mode} onClose={close} onCompare={() => setMode("submissions")} round={round} />)}
    </>,
  };
}
