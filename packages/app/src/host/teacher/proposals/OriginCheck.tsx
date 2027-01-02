import { Button } from "@ductura/ui";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Suggestion } from "@/components/editor/suggestions";
import type { LiveView } from "@/client/live-reader";
import type { CommentState } from "@/client/shown-versions";
import { textBlocksOfDocument } from "../../shared/provenance/marked-text";
import { readSuggestionOrigins, type OriginNotice, type OriginSnapshot } from "../../shared/suggestion-origins";
import { teacherProposalsMessages as t } from "./messages.hr";

// Only an explicit server binding of the displayed hash to the revision.
// The legacy fallback to the newest version is not evidence for this check.
export function shownSnapshot(documentId: string, view: LiveView & { awaitingPublication?: boolean }, revision: number | null,
  binding: CommentState | undefined): OriginSnapshot | undefined {
  if (!binding || binding.documentId !== documentId || binding.hash !== view.hash || binding.submitted !== view.submitted ||
    (binding.shared ? binding.revision : undefined) !== view.sharedRevision ||
    binding.revision !== revision || revision < 1 || view.connection !== "live" || view.awaitingPublication || !view.document) return;
  const blocks = textBlocksOfDocument(view.document);
  return blocks ? { documentId, revision, blocks } : undefined;
}

type Answer = "reading" | "unavailable" | OriginNotice[];
export function OriginCheck({ snapshot, proposals, current }: {
  snapshot: OriginSnapshot; proposals: readonly Suggestion[]; current: () => boolean;
}) {
  const request = useRef(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  useLayoutEffect(() => {
    const clear = () => { request.current++; flushSync(() => setAnswer(null)); };
    setAnswer(null);
    window.addEventListener("pagehide", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      request.current++;
      window.removeEventListener("pagehide", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, [snapshot, proposals, current]);
  if (!current()) return null;

  const read = async () => {
    if (answer === "reading" || !current() || document.hidden) return;
    const token = ++request.current;
    const active = () => token === request.current && current() && !document.hidden;
    setAnswer("reading");
    const result = await readSuggestionOrigins(snapshot, proposals, active);
    if (active()) setAnswer(result ?? "unavailable");
  };

  return <>
    <Button tone="quiet" disabled={answer === "reading"} onClick={() => void read()}>{t.checkVersion(snapshot.revision)}</Button>
    <div role="status" aria-atomic="true">
      {answer === "reading" ? t.checking : answer === "unavailable" ? t.checkUnavailable :
        answer && (answer.length ? answer.map(item =>
          <p key={item.number}>{t.confirmed(item.number, snapshot.revision, item.deletion)}</p>) : t.noBinding)}
    </div>
    <p>{t.limit}</p>
  </>;
}
