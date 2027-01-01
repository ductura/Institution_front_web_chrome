"use client";

import { useEffect, useState } from "react";

import { stepNotes, stepTrail, type StepNote } from "@/client/step-explanations";

import { replayLink } from "../../shared/replay-entry/entry";
import type { ChangeAt, EventAt } from "../work-overview/change-at";
import { at, segmentLine } from "./model";
import { n10Messages as text } from "./messages.hr";
import local from "./SummaryPage.module.css";

type Explanations = readonly StepNote[] | "unavailable" | null;

/** The explanations of a work, read once and only when a line can be tied to a step; null while they are read. */
export function useExplanations(documentId: string, wanted: boolean): Explanations {
  const [read, setRead] = useState<{ documentId: string; rows: Explanations } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void stepNotes.list(documentId).then((result) => {
      if (live) setRead({ documentId, rows: result.kind === "ok" ? result.rows : "unavailable" });
    }, () => { if (live) setRead({ documentId, rows: "unavailable" }); });
    return () => { live = false; };
  }, [documentId, wanted]);
  return read?.documentId === documentId ? read.rows : null;
}

/** R-3: under a paste, its later rework and its explanation. Nothing until the record is read. */
export function PasteStoryLines({ changeAt, event, name, replayHref, explanations }: {
  changeAt: ChangeAt | null; event: EventAt; name: string; replayHref: string | null; explanations: Explanations;
}) {
  if (!changeAt?.story) return null;
  const index = changeAt(event);
  const story = index === null ? null : changeAt.story(index);
  if (story === null) return <span className={local.story}>{text.storyUnknown}</span>;
  const { step, later, whole } = story;
  return (
    <>
      <span className={local.story} data-story="rework">
        {later ? text.laterEdit(segmentLine(later.at)) : whole ? text.laterNone : text.laterNoneRead}
        {later && replayHref !== null && <> <a aria-label={`${text.laterJump}, ${name}`}
          href={replayLink(replayHref, "summary", { kind: "step", index: later.index })}>{text.laterJump}</a></>}
      </span>
      {step && explanations !== null && <span className={local.story} data-story="explanation">{explanationLine(explanations, step)}</span>}
    </>
  );
}

function explanationLine(rows: Exclude<Explanations, null>, step: Parameters<typeof stepTrail>[1]): string {
  if (rows === "unavailable") return text.explanationUnavailable;
  const head = stepTrail(rows, step)?.head;
  if (!head) return text.explanationNone;
  return head.text === null ? text.explanationWordless(at(head.at)) : text.explanation(head.text, at(head.at));
}
