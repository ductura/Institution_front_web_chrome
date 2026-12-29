import { Details } from "@ductura/ui";
import { useMemo, useState } from "react";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { reviewAnchors } from "./review-anchors";
import { storyEvents } from "./story-events";
import { chronologyMessages as t } from "./story-events.messages.hr";
import type { SubmissionEvent, Submissions } from "./submissions";
import css from "./Story.module.css";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Props = {
  record: Parameters<typeof reviewAnchors>[0];
  entries: Player["entries"];
  sources: Parameters<typeof storyEvents>[1];
  shownOf: (step: number) => number;
  submissions: readonly SubmissionEvent[];
  sent: Submissions;
  documentId: string | undefined;
  current: () => boolean;
  onOpen: (button: HTMLButtonElement, index: number) => void;
};

const batch = 30;

export function StoryEvents({ record, entries, sources, shownOf, submissions, sent, documentId, current, onOpen }: Props) {
  const [expired, setExpired] = useState(false);
  const [limit, setLimit] = useState(batch);
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => {
    // The track may also mark a pinned revision without a history. Here the
    // chronology needs an unwithdrawn submission bound to the same document.
    const anchors = documentId && sent.size ? reviewAnchors(record, documentId, submissions, [], shownOf) : [];
    const positions = new Set(anchors.filter(a => a.submission && sent.has(a.index)).map(a => a.index));
    return storyEvents(entries, sources, positions);
  }, [record, entries, sources, submissions, shownOf, sent, documentId]);
  if (expired || !current() || !rows.length) return null;
  const allowed = () => {
    if (current()) return true;
    setExpired(true);
    return false;
  };
  return <Details className={css.day} data-story-events="" summary={t.title} onToggle={event => {
    if (!allowed()) return;
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) setLimit(batch);
  }}>
    {open && <>
      <p>{t.scope}</p>
      <p>{t.limits}</p>
      <ol>{rows.slice(0, limit).map(({ label, note, evidence, index }, i) => <li key={i}>
        {index === null ? label : <button type="button" className={css.jump}
          onClick={event => { if (allowed()) onOpen(event.currentTarget, index); }}>{label}</button>}
        {note && <p>{note}</p>}
        {evidence && <p>{evidence}</p>}
      </li>)}</ol>
      {rows.length > limit && <button type="button" className={css.jump} onClick={() => { if (allowed()) setLimit(limit + batch); }}>{t.more}</button>}
    </>}
  </Details>;
}
