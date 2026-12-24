import type { ChapterDifference } from "./chapter-differences";
import styles from "./CompareControls.module.css";
import { compareMessages as m } from "./compare.messages.hr";
import { sessionDate, type SessionSpan } from "./model";

/** What "Usporedi verzije" compares: the ends of two sessions, and one chapter of them at a time. */
export function CompareControls({ spans, first, second, firstLabel, secondLabel, onFirst, onSecond, chapters, chapter, onChapter, onlyChanged, onOnlyChanged, gap }: {
  spans: readonly SessionSpan[]; first: number | null; second: number | null; firstLabel: string; secondLabel: string;
  onFirst: (span: SessionSpan) => void; onSecond: (span: SessionSpan) => void;
  chapters: readonly ChapterDifference[]; chapter: ChapterDifference | null; onChapter: (chapter: ChapterDifference | null) => void;
  onlyChanged: boolean; onOnlyChanged: (on: boolean) => void; gap: boolean;
}) {
  const changed = chapters.filter((c) => c.changed);
  const shown = chapter ? [chapter] : chapters;
  const added = shown.reduce((sum, c) => sum + c.added, 0);
  const removed = shown.reduce((sum, c) => sum + c.removed, 0);
  const session = (label: string, value: number | null, other: string, choose: (span: SessionSpan) => void) => (
    <label><span>{label}</span>
      <select value={value ?? ""} onChange={(e) => {
        const span = spans.find((s) => s.number === Number(e.currentTarget.value));
        if (span) choose(span);
      }}>
        {value === null && <option value="">{other}</option>}
        {spans.map((s) => <option key={s.number} value={s.number}>{m.sessionEnd(s.number)}, {sessionDate(s.endedAt)}</option>)}
      </select>
    </label>
  );
  return (
    <div className={styles.controls} role="group" aria-label={m.label}>
      {spans.length > 1 && <>
        {session(m.first, first, firstLabel, onFirst)}
        {session(m.second, second, secondLabel, onSecond)}
      </>}
      {chapters.some((c) => c.label !== null) && <>
        <label><span>{m.chapter}</span>
          <select value={chapter?.key ?? ""} onChange={(e) => onChapter(chapters.find((c) => c.key === e.currentTarget.value) ?? null)}>
            <option value="">{m.whole}</option>
            {(onlyChanged && changed.length > 0 ? changed : chapters).map((c) => <option key={c.key} value={c.key}>{c.label ?? m.start}</option>)}
          </select>
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={onlyChanged} onChange={(e) => onOnlyChanged(e.currentTarget.checked)} />
          <span>{m.onlyChanged}</span>
        </label>
      </>}
      <p role="status">
        {!shown.some((c) => c.changed) ? m.same : added + removed === 0 ? m.notText : m.counts(added, removed)}
        {chapter && chapter.after.length === 0 && " " + m.onlyFirst}
        {chapter && chapter.before.length === 0 && " " + m.onlySecond}
        {gap && " " + m.gap}
      </p>
      {first !== null && <p>{m.explanation}</p>}
    </div>
  );
}
