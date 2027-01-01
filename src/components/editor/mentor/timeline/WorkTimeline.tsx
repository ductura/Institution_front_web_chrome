"use client";

import { Button, Dialog } from "@ductura/ui";
import { Fragment, useEffect, useState } from "react";
import { readConsultationVersions, type VersionsPage } from "../../../../client/consultation-records";
import type { WorkMilestone } from "../../../../client/work-milestones";
import { mentorWorkHr as t } from "../work-state/messages.hr";
import { pastDeadlines, readSlots, readThesisDates, timelineEvents, todayIndex, type Slot, type ThesisDates, type TimelineEvent } from "./work-timeline";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });

export function MentorTime({ at }: { at: string }) {
  return <time dateTime={at}>{date.format(new Date(at))}</time>;
}

function eventLabel(event: TimelineEvent) {
  if ("title" in event) return `${t.event[event.kind]}: ${event.title}`;
  if ("revision" in event) return `${t.event[event.kind]}: ${event.revision}`;
  return t.event[event.kind];
}

export function WorkTimeline({ documentId, milestones, firstPage, onClose }: {
  documentId: string;
  milestones: WorkMilestone[] | null | undefined;
  firstPage: VersionsPage | null | undefined;
  onClose: () => void;
}) {
  const [slots, setSlots] = useState<Slot[] | null>();
  const [thesis, setThesis] = useState<ThesisDates | null>();
  const [pages, setPages] = useState<VersionsPage[]>([]);
  const [pageRead, setPageRead] = useState<"idle" | "loading" | "error">("idle");
  const [cursorToLoad, setCursorToLoad] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void readSlots(documentId).then((result) => { if (live) setSlots(result); });
    void readThesisDates(documentId).then((result) => { if (live) setThesis(result); });
    return () => { live = false; };
  }, [documentId]);

  useEffect(() => {
    if (cursorToLoad === null) return;
    let live = true;
    void readConsultationVersions(documentId, cursorToLoad).then((page) => {
      if (!live) return;
      if (page) setPages((previous) => [...previous, page]);
      setPageRead(page ? "idle" : "error");
      setCursorToLoad(null);
    });
    return () => { live = false; };
  }, [documentId, cursorToLoad]);

  const cursor = (pages.at(-1) ?? firstPage)?.nextBeforeRevision;
  const versions = [ ...(firstPage?.versions ?? []), ...pages.flatMap((page) => page.versions) ];
  const events = timelineEvents(milestones ?? [], slots ?? [], versions, thesis);
  const untimed = versions.filter((version) => version.savedMinute === null);
  const now = Date.now();
  const today = todayIndex(events, now);
  const loading = milestones === undefined || slots === undefined || firstPage === undefined || thesis === undefined;
  const unavailable = [milestones, slots, firstPage, thesis].includes(null) || pageRead === "error";
  return (
    <Dialog sheet open title={t.timelineTitle} onClose={onClose}>
      {(loading || pageRead === "loading") && <p role="status">{t.timelineLoading}</p>}
      {unavailable && <p role="alert">{t.timelineUnavailable}</p>}
      {!loading && !unavailable && events.length + untimed.length === 0 && <p role="status">{t.timelineEmpty}</p>}
      {events.length > 0 && !unavailable && <p>{t.pastDeadlines(pastDeadlines(events, now))}</p>}
      {events.length > 0 && <ol>
        {events.map((event, i) => <Fragment key={event.key}>
          {i === today && <li data-today=""><strong>{t.today}</strong></li>}
          <li><MentorTime at={event.at} />: {eventLabel(event)}</li>
        </Fragment>)}
        {today === events.length && <li data-today=""><strong>{t.today}</strong></li>}
      </ol>}
      {untimed.map((version) => <p key={version.revision}>{t.untimedSubmission(version.revision)}</p>)}
      {cursor != null && <Button tone="quiet" disabled={pageRead === "loading"} onClick={() => {
        setPageRead("loading");
        setCursorToLoad(cursor);
      }}>{t.older}</Button>}
    </Dialog>
  );
}
