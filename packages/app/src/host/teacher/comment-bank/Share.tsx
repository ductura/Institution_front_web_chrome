import { useEffect, useState } from "react";
import { Select } from "@ductura/ui";
import { commentBankMessages as text } from "./messages.hr";
import { bankOffersSharing, isMine, type BankEntry, type CommentBankPort, type ShareCoursesRead } from "./model";

/** What the forms and rows need to know about sharing: null while it is not offered, `courses` null while they load. */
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

/** "Podijeli s kolegijem": off until the teacher picks a course; the hint says who will see the entry. */
export function ShareField({ sharing, value, onChange, busy }: {
  sharing: NonNullable<Sharing>; value: string | null; onChange: (value: string | null) => void; busy: boolean;
}) {
  const { courses } = sharing;
  const known = courses?.kind === "ready" ? courses.courses : [];
  // A course the list does not name keeps its own choice, so opening the form never drops the sharing.
  const options = [
    ...known.map(({ id, label }) => ({ value: id, label })),
    ...(value === null || known.some(({ id }) => id === value) ? [] : [{ value, label: text.shareOtherCourse }]),
  ];
  return <Select label={text.share} name="share" value={value ?? ""} placeholder={text.shareNone} options={options} busy={busy || courses === null}
    hint={courses?.kind === "unavailable" ? text.shareCoursesUnavailable : text.shareHint}
    onChange={({ currentTarget: { value: next } }) => onChange(next === "" ? null : next)} />;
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
