"use client";

// NF-N-OBJAVA-WEB: the list of the course's announcements, newest first as the server gives them (the page is a
// news list in time order, not a roster, so it is not alphabetical). Used on the student's course page and on the
// teacher's course and group pages. A failed read says "unavailable" with a button, never "no announcements".
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card } from "@ductura/ui";

import { useRegion } from "../../settings/region/use-region";
import { announcementsText as t } from "./announcements.messages.hr";
import { appendPage, readAnnouncements, type Announcement, type AnnouncementsRead } from "./announcements";

export type AnnouncementsReader = typeof readAnnouncements;

export type AnnouncementListProps = {
  readonly role: "teacher" | "student";
  readonly courseId: string;
  /** Group names by id, so a line can say which group it is for; an unknown group id says "Za jednu grupu". */
  readonly groupNames?: ReadonlyMap<string, string> | null;
  /** Only announcements for this group (and for the whole course) are shown; omitted: all. */
  readonly onlyGroupId?: string | null;
  /** Changes when the parent confirmed a new announcement; the list is then read again. */
  readonly version?: number;
  readonly read?: AnnouncementsReader;
  readonly onSignedOut?: () => void;
};

export function AnnouncementList({ role, courseId, groupNames = null, onlyGroupId = null, version = 0, read = readAnnouncements, onSignedOut }: AnnouncementListProps) {
  const region = useRegion("hr");
  const [first, setFirst] = useState<AnnouncementsRead | null>(null);
  const [older, setOlder] = useState<readonly Announcement[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;

  useEffect(() => {
    let current = true;
    void read(role, courseId).then((answer) => {
      if (!current) return;
      setFirst(answer);
      setOlder([]);
      setMoreFailed(false);
      setNext(answer.kind === "ready" ? answer.page.nextBefore : null);
      if (answer.kind === "signedOut") signedOut.current?.();
    });
    return () => { current = false; };
  }, [role, courseId, version, attempt, read]);

  const more = useCallback(async () => {
    if (next === null || busy) return;
    setBusy(true);
    setMoreFailed(false);
    const answer = await read(role, courseId, next);
    if (!live.current) return;
    setBusy(false);
    if (answer.kind !== "ready") { setMoreFailed(true); return; }
    setOlder((shown) => appendPage(shown, answer.page.announcements));
    setNext(answer.page.nextBefore === next ? null : answer.page.nextBefore);
  }, [busy, courseId, next, read, role]);

  const all = first?.kind === "ready" ? appendPage(first.page.announcements, older) : [];
  const shown = onlyGroupId === null ? all : all.filter((a) => a.groupId === null || a.groupId === onlyGroupId);
  const target = (a: Announcement): string => (a.groupId === null ? t.wholeCourse : (groupNames?.get(a.groupId) !== undefined ? t.forGroup(groupNames.get(a.groupId) as string) : t.forOneGroup));

  return (
    <div data-testid="objave-popis">
      <Card title={t.heading} level={2}>
        {first === null && <p className="note" role="status">{t.loading}</p>}
        {first?.kind === "signedOut" && <p className="note" role="alert">{t.signedOut}</p>}
        {first?.kind === "denied" && <p className="note" role="alert">{t.denied}</p>}
        {first?.kind === "unavailable" && (
          <>
            <p className="note" role="alert">{t.unavailable}</p>
            <Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>
          </>
        )}
        {first?.kind === "ready" && shown.length === 0 && <p className="note" role="status">{t.empty}</p>}
        {first?.kind === "ready" && shown.map((a) => (
          <article key={a.announcementId} data-testid="objava" aria-labelledby={`objava-${a.announcementId}`}>
            <h3 id={`objava-${a.announcementId}`}>{a.title}</h3>
            <p className="meta">
              {target(a)}. {t.postedAt(region.dateTime(a.createdAt))}.{a.correctsId === null ? "" : ` ${t.corrects}.`}
            </p>
            <p style={{ whiteSpace: "pre-line" }}>{a.body}</p>
          </article>
        ))}
        {first?.kind === "ready" && next !== null && (
          <Button tone="secondary" busy={busy} onClick={() => void more()}>{busy ? t.moreBusy : t.more}</Button>
        )}
        {moreFailed && <p className="note" role="alert">{t.unavailable}</p>}
      </Card>
    </div>
  );
}
