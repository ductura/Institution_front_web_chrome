import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Select } from "@ductura/ui";

import { RowAction } from "../../institution/RowAction";
import bank from "./bank.module.css";
import { commentBankMessages as text } from "./messages.hr";
import { bankOffersSharing, entryStart, isMine, type BankEntry, type BankInput, type CommentBankPort, type ShareCoursesRead } from "./model";

/** What the rows need to know about sharing: null while it is not offered, `courses` null while they load. */
export type Sharing = { readonly courses: ShareCoursesRead | null } | null;

/** Reads the teacher's courses once the bank's answer shows that the server knows sharing; before that nothing is asked for.
 * They are read again each time a choice opens (`opened` is its entry), because the teacher's courses can change while the page stands. */
export function useSharing(port: CommentBankPort, entries: readonly BankEntry[] | null, opened: string | null = null): Sharing {
  const offered = entries !== null && port.courses !== undefined && bankOffersSharing(entries);
  const [courses, setCourses] = useState<ShareCoursesRead | null>(null);
  /** Only the newest answer counts; one that failed does not take away a list that was already read. */
  const newest = useRef(0);
  const load = useCallback(() => {
    if (!offered || port.courses === undefined) return;
    const turn = ++newest.current;
    const take = (next: ShareCoursesRead) => {
      if (turn === newest.current) setCourses((now) => (next.kind === "unavailable" && now?.kind === "ready" ? now : next));
    };
    port.courses().then(take).catch(() => take({ kind: "unavailable" }));
  }, [offered, port]);
  useEffect(() => { load(); return () => { newest.current += 1; }; }, [load]);
  useEffect(() => { if (opened !== null) load(); }, [load, opened]);
  return offered ? { courses } : null;
}

const courseLabel = (sharing: Sharing, id: string): string | null =>
  sharing?.courses?.kind === "ready" ? sharing.courses.courses.find((course) => course.id === id)?.label ?? null : null;

/** The entry as it stands with only its sharing changed: a course, or null to stop. */
export const shareInput = (entry: BankEntry, sharedCourseId: string | null): BankInput =>
  ({ text: entry.body, kind: entry.kind, label: entry.label, category: entry.category ?? null, sharedCourseId });

/** The row's one sharing action: "Podijeli s kolegijem" opens the course choice in the row, "Prestani dijeliti" stops at once. */
export function ShareAction({ entry, sharing, open, busy, onToggle, onShare }: {
  entry: BankEntry; sharing: Sharing; open: boolean; busy: boolean; onToggle: () => void; onShare: (courseId: string | null) => void;
}) {
  if (sharing === null) return null;
  const shared = (entry.sharedCourseId ?? null) !== null;
  const label = shared ? text.shareStop : text.share;
  return <RowAction opens={!shared} disabled={busy} aria-expanded={shared ? undefined : open} aria-label={`${label}: ${entryStart(entry.body)}`} data-share=""
    onClick={() => (shared ? onShare(null) : onToggle())}>{label}</RowAction>;
}

/** The course choice under the row's text; nothing is shared until the teacher picks a course and confirms.
 * `refused` is the course the server did not take; the error stands at the choice until another one is picked. */
export function SharePanel({ sharing, busy, refused, onShare, onCancel }: {
  sharing: NonNullable<Sharing>; busy: boolean; refused: string | null; onShare: (courseId: string) => void; onCancel: () => void;
}) {
  const [course, setCourse] = useState("");
  const error = course !== "" && course === refused ? text.shareNotTaught : undefined;
  const panel = useRef<HTMLDivElement>(null);
  // The confirm button was disabled while the request ran, so the reader is brought to the choice and its error.
  useEffect(() => { if (error !== undefined && !busy) panel.current?.querySelector("select")?.focus(); }, [error, busy]);
  const { courses } = sharing;
  const options = courses?.kind === "ready" ? courses.courses.map(({ id, label }) => ({ value: id, label })) : [];
  // A course that is no longer in the list read again is not a choice any more.
  const picked = options.some(({ value }) => value === course) ? course : "";
  return (
    <div ref={panel} className={bank.panel} role="group" aria-label={text.share}>
      <div className={bank.choice}>
        <Select className={bank.pick} label={text.shareCourse} name="share" value={picked} placeholder={text.sharePick} options={options} busy={busy || courses === null} error={error}
          hint={courses?.kind === "unavailable" ? text.shareCoursesUnavailable : text.shareHint}
          onChange={({ currentTarget }) => setCourse(currentTarget.value)} />
        <div className="acts">
          <Button size="small" disabled={busy || picked === ""} onClick={() => onShare(picked)}>{text.shareConfirm}</Button>
          <RowAction disabled={busy} onClick={onCancel}>{text.cancel}</RowAction>
        </div>
      </div>
    </div>
  );
}

/** What a row says about sharing: another teacher's entry, the teacher's own shared one, or nothing. */
export function shareLine(entry: BankEntry, sharing: Sharing): string | null {
  const id = entry.sharedCourseId ?? null;
  const course = id === null ? null : courseLabel(sharing, id);
  if (!isMine(entry)) return text.fromColleague(course);
  if (id === null) return null;
  // Said only when the list was really read; until then the course is just not named.
  return course === null && sharing?.courses?.kind === "ready" ? text.sharedNotTaught : text.sharedWith(course);
}

export function ShareMark({ entry, sharing }: { entry: BankEntry; sharing: Sharing }) {
  const line = shareLine(entry, sharing);
  return line === null ? null : <span className="meta">{line}</span>;
}
