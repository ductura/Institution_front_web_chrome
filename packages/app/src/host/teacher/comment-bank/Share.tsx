import { useEffect, useState } from "react";
import { Button, Select } from "@ductura/ui";
import bank from "./bank.module.css";
import { commentBankMessages as text } from "./messages.hr";
import { bankOffersSharing, isMine, type BankEntry, type BankInput, type CommentBankPort, type ShareCoursesRead } from "./model";

/** What the rows need to know about sharing: null while it is not offered, `courses` null while they load. */
export type Sharing = { readonly courses: ShareCoursesRead | null } | null;

/** Reads the teacher's courses once the bank's answer shows that the server knows sharing; before that nothing is asked for. */
export function useSharing(port: CommentBankPort, entries: readonly BankEntry[] | null): Sharing {
  const offered = entries !== null && port.courses !== undefined && bankOffersSharing(entries);
  const [courses, setCourses] = useState<ShareCoursesRead | null>(null);
  useEffect(() => {
    if (!offered || port.courses === undefined) return;
    let live = true;
    port.courses().then((read) => { if (live) setCourses(read); }).catch(() => { if (live) setCourses({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [offered, port]);
  return offered ? { courses } : null;
}

const courseLabel = (sharing: Sharing, id: string): string | null =>
  sharing?.courses?.kind === "ready" ? sharing.courses.courses.find((course) => course.id === id)?.label ?? null : null;

/** The entry as it stands with only its sharing changed: a course, or null to stop. */
export const shareInput = (entry: BankEntry, sharedCourseId: string | null): BankInput =>
  ({ text: entry.body, kind: entry.kind, label: entry.label, category: entry.category ?? null, sharedCourseId });

/** The row's one sharing action: "Podijeli s kolegijem" opens the course choice in the row, "Prestani dijeliti" stops at once. */
export function ShareAction({ entry, sharing, open, busy, quiet = false, onToggle, onShare }: {
  entry: BankEntry; sharing: Sharing; open: boolean; busy: boolean; quiet?: boolean; onToggle: () => void; onShare: (courseId: string | null) => void;
}) {
  if (sharing === null) return null;
  const shared = (entry.sharedCourseId ?? null) !== null;
  return <Button tone={quiet ? "quiet" : "secondary"} size="small" disabled={busy} aria-expanded={shared ? undefined : open}
    onClick={() => (shared ? onShare(null) : onToggle())}>{shared ? text.shareStop : text.share}</Button>;
}

/** The course choice under the row's text; nothing is shared until the teacher picks a course and confirms. */
export function SharePanel({ sharing, busy, onShare, onCancel }: {
  sharing: NonNullable<Sharing>; busy: boolean; onShare: (courseId: string) => void; onCancel: () => void;
}) {
  const [course, setCourse] = useState("");
  const { courses } = sharing;
  const options = courses?.kind === "ready" ? courses.courses.map(({ id, label }) => ({ value: id, label })) : [];
  return (
    <div className={bank.panel} role="group" aria-label={text.share}>
      <div className={bank.choice}>
        <Select className={bank.pick} label={text.shareCourse} name="share" value={course} placeholder={text.sharePick} options={options} busy={busy || courses === null}
          hint={courses?.kind === "unavailable" ? text.shareCoursesUnavailable : text.shareHint}
          onChange={({ currentTarget }) => setCourse(currentTarget.value)} />
        <div className="acts">
          <Button tone="secondary" size="small" disabled={busy || course === ""} onClick={() => onShare(course)}>{text.shareConfirm}</Button>
          <Button tone="secondary" size="small" disabled={busy} onClick={onCancel}>{text.cancel}</Button>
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
  return id === null ? null : text.sharedWith(course);
}

export function ShareMark({ entry, sharing }: { entry: BankEntry; sharing: Sharing }) {
  const line = shareLine(entry, sharing);
  return line === null ? null : <span className="meta">{line}</span>;
}
