"use client";

// NF-N-OBJAVA-WEB: the list of the course's announcements, newest first as the server gives them (the page is a
// news list in time order, not a roster, so it is not alphabetical). Used on the student's course page and on the
// teacher's course and group pages. A failed read says "unavailable" with its action, never "no announcements".
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Card } from "@ductura/ui";

import { LoadAlert } from "../../states/States";
import { useRegion } from "../../settings/region/use-region";
import look from "../look/look.module.css";
import sections from "./CourseSections.module.css";
import styles from "./AnnouncementList.module.css";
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
  /** Every announcement read so far, also those of other groups that the list leaves out. */
  readonly onShown?: (announcements: readonly Announcement[]) => void;
};

/** How many of the newest ones the student's course page opens with. */
const NEWEST = 3;

/** A long announcement is shortened to a few lines, with a button that opens it in full. */
function Text({ open, children }: { open: boolean; children: string }) {
  const [full, setFull] = useState(open);
  const [long, setLong] = useState(false);
  const body = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (open) setFull(true); }, [open]);
  useLayoutEffect(() => {
    const node = body.current;
    if (node !== null && !full) setLong(node.scrollHeight > node.clientHeight + 1);
  }, [full, children]);
  return (
    <>
      <p ref={body} className={look.text} data-short={full ? undefined : ""}>{children}</p>
      {long ? <button type="button" className={look.link} aria-expanded={full} onClick={() => setFull(!full)}>{full ? t.less : t.whole}</button> : null}
    </>
  );
}

export function AnnouncementList(props: AnnouncementListProps) {
  return <CourseAnnouncements key={JSON.stringify([props.role, props.courseId, props.onlyGroupId, props.version])} {...props} />;
}

function CourseAnnouncements({ role, courseId, groupNames = null, onlyGroupId = null, version = 0, read = readAnnouncements, onSignedOut, onShown }: AnnouncementListProps) {
  const region = useRegion("hr");
  const [first, setFirst] = useState<AnnouncementsRead | null>(null);
  const [older, setOlder] = useState<readonly Announcement[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [again, setAgain] = useState(false);
  const [anchor, setAnchor] = useState("");
  const [limit, setLimit] = useState(NEWEST);
  const visited = useRef(new Set<string>());
  const list = useRef<HTMLDivElement>(null);
  const focused = useRef("");
  useEffect(() => {
    if (role !== "student") return;
    const sync = () => {
      const hash = window.location.hash.toLowerCase();
      focused.current = "";
      setAnchor(/^#objava-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(hash) ? hash.slice(1) : "");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [role]);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;

  useEffect(() => {
    let current = true;
    void read(role, courseId).then((answer) => {
      if (!current) return;
      setFirst(answer);
      setAgain(false);
      setOlder([]);
      setMoreFailed(false);
      setNext(answer.kind === "ready" ? answer.page.nextBefore : null);
      if (answer.kind === "signedOut") signedOut.current?.();
    });
    return () => { current = false; };
  }, [role, courseId, version, attempt, read]);

  const reported = useRef(onShown);
  reported.current = onShown;
  useEffect(() => {
    if (first?.kind === "ready") reported.current?.(appendPage(first.page.announcements, older));
  }, [first, older]);

  const more = useCallback(async () => {
    if (next === null || busy) return;
    setBusy(true);
    const answer = await read(role, courseId, next);
    if (!live.current) return;
    setBusy(false);
    setMoreFailed(answer.kind !== "ready");
    if (answer.kind !== "ready") return;
    setOlder((shown) => appendPage(shown, answer.page.announcements));
    setLimit(Number.POSITIVE_INFINITY);
    visited.current.add(next);
    const cursor = answer.page.nextBefore;
    setNext(cursor && visited.current.has(cursor) ? null : cursor);
  }, [busy, courseId, next, read, role]);

  const all = first?.kind === "ready" ? appendPage(first.page.announcements, older) : [];
  const shown = onlyGroupId === null ? all : all.filter((a) => a.groupId === null || a.groupId === onlyGroupId);
  const found = anchor !== "" && shown.some(a => "objava-" + a.announcementId === anchor);
  const missing = anchor !== "" && first?.kind === "ready" && !found && next === null;
  useEffect(() => {
    if (!anchor || first?.kind !== "ready" || focused.current === anchor) return;
    if (!found && next && !busy && !moreFailed) {
      void more();
      return;
    }
    const node = found ? document.getElementById(anchor)
      : missing ? list.current?.querySelector<HTMLElement>("[data-missing]") : null;
    if (!node || !list.current?.contains(node)) return;
    focused.current = anchor;
    node.focus({ preventScroll: true });
    node.scrollIntoView?.({ block: "center" });
  }, [anchor, first, found, next, busy, moreFailed, missing, more]);
  const target = (a: Announcement): string => (a.groupId === null ? t.wholeCourse : (groupNames?.get(a.groupId) !== undefined ? t.forGroup(groupNames.get(a.groupId) as string) : t.forOneGroup));

  const student = role === "student";
  // The student sees the newest ones first; the older ones already read open before the next page is asked for.
  const visible = student && !shown.slice(limit).some((a) => `objava-${a.announcementId}` === anchor) ? shown.slice(0, limit) : shown;
  const rest = visible.length < shown.length;
  const parts = (
    <>
        {first === null && <p className="note" role="status">{t.loading}</p>}
        {first?.kind === "signedOut" && <p className="note" role="alert">{t.signedOut}</p>}
        {first?.kind === "denied" && <p className="note" role="alert">{t.denied}</p>}
        {first?.kind === "unavailable" && (
          <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { setAgain(true); setAttempt((n) => n + 1); }, busy: again ? t.loading : undefined }} />
        )}
        {missing && <p data-missing="" tabIndex={-1} role="status">{t.missing}</p>}
        {first?.kind === "ready" && !missing && shown.length === 0 && <p className="note" role="status">{t.empty}</p>}
        {first?.kind === "ready" && visible.map((a) => (
          <article key={a.announcementId} data-testid="objava" aria-labelledby={`objava-${a.announcementId}`}>
            <h3 tabIndex={student ? -1 : undefined} id={`objava-${a.announcementId}`}>{a.title}</h3>
            <p className="meta">
              {target(a)}. {t.postedAt(region.dateTime(a.createdAt))}.{a.correctsId === null ? "" : ` ${t.corrects}.`}
            </p>
            {student ? <Text open={`objava-${a.announcementId}` === anchor}>{a.body}</Text> : <p className={styles.body}>{a.body}</p>}
          </article>
        ))}
        {first?.kind === "ready" && (rest || (next !== null && !moreFailed)) && (
student ? <button type="button" className={look.link} aria-busy={busy || undefined} onClick={() => (rest ? setLimit(shown.length) : void more())}>{busy ? t.moreBusy : t.more}</button>
            : <Button tone="secondary" busy={busy} onClick={() => void more()}>{busy ? t.moreBusy : t.more}</Button>
        )}
        {moreFailed && <LoadAlert body={t.unavailable} retry={{ label: t.more, onRetry: () => void more(), busy: busy ? t.moreBusy : undefined }} />}
    </>
  );
  return (
    <div ref={list} data-testid="objave-popis" data-role={role} className={styles.list}>
      {student ? <section className={sections.news} aria-labelledby="kolegij-obavijesti"><div className={sections.head}><h2 id="kolegij-obavijesti" tabIndex={-1}>{t.heading}</h2></div>{parts}</section>
        : <Card title={t.heading} level={2}>{parts}</Card>}
    </div>
  );
}
