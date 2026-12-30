import { replayRichBlock } from "@/components/replay/replay-view";
import type { ChapterDifference } from "./chapter-differences";
import styles from "./CompareControls.module.css";
import { compareMessages as m } from "./compare.messages.hr";
import { n09Messages } from "./messages.hr";
import { sessionDate, type SessionSpan } from "./model";

/** What "Usporedi verzije" compares: the ends of two sessions, and one chapter of them at a time. */
export function CompareControls({ spans, first, second, firstLabel, secondLabel, onFirst, onSecond, chapters, chapter, onChapter, onlyChanged, onOnlyChanged, coverChanged, firstLater, gap, reported, level }: {
  spans: readonly SessionSpan[]; first: number | null; second: number | null; firstLabel: string; secondLabel: string;
  onFirst: (span: SessionSpan) => void; onSecond: (span: SessionSpan) => void;
  chapters: readonly ChapterDifference[]; chapter: ChapterDifference | null; onChapter: (chapter: ChapterDifference | null) => void;
  onlyChanged: boolean; onOnlyChanged: (on: boolean) => void;
  coverChanged: boolean; firstLater: boolean; gap: boolean; reported: boolean;
  /** R-61: how the changes between the two are known; null when that is not one answer for all, absent when nothing lies between. */
  level?: string | null | undefined;
}) {
  const changed = chapters.filter((c) => c.changed);
  const shown = chapter ? [chapter] : chapters;
  const formulas = shown.flatMap(c => chapter ? c.formulas.filter(f => f.sameChapter) : c.formulas);
  // An inline expression has no persistent id. The paired id belongs to its
  // paragraph, so a swap across two paragraphs also produces two pairs.
  const paired = new Set(formulas.map(f => f.id));
  const hasSlots = paired.size > 0 && shown.some(c => c.after.some(node => {
    const block = replayRichBlock(node);
    return block?.type === "box" ? block.children.some(part => paired.has(part.id))
      : block?.type === "paragraph" && paired.has(node.id);
  }));
  const firstGroup = shown.flatMap(c => c.unpaired?.first ?? []);
  const secondGroup = shown.flatMap(c => c.unpaired?.second ?? []);
  const separate = firstGroup.length + secondGroup.length > 0;
  const group = (values: string[]) => values.length === 0 ? m.emptyGroup :
    <ul>{values.map((tex, i) => <li key={i}><code>{tex}</code></li>)}</ul>;
  const added = shown.reduce((sum, c) => sum + c.added, 0);
  const removed = shown.reduce((sum, c) => sum + c.removed, 0);
  const cover = coverChanged && chapter === null;
  const status = [
    added + removed > 0 ? m.counts(added, removed) : shown.some((c) => c.edited) && m.notText,
    shown.some((c) => c.unmarked) && m.unmarked,
    shown.some((c) => c.formula) && m.formula,
    shown.some((c) => c.moved) && (chapter ? m.moved : m.order),
    !shown.some((c) => c.changed) && (cover ? m.sameChapters : m.same),
    cover && m.cover,
    chapter?.after.length === 0 && m.onlyFirst,
    chapter?.before.length === 0 && m.onlySecond,
    firstLater && m.firstLater,
    gap && m.gap,
    reported && m.reported,
    (gap || reported) && m.derived,
    gap && m.unknown,
    gap && !reported && n09Messages.gapCause,
  ].filter(Boolean).join(" ");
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
      <p role="status">{status}</p>
      {level !== undefined && <p>{(gap || reported) && level ? m.recorded(level) : level ?? m.levels}</p>}
      {first !== null && second !== null && <p>{m.explanation}</p>}
      {(formulas.length > 0 || separate) && <details className={styles.formulas}>
        <summary>{m.formulaChanges}</summary>
        {hasSlots && <p>{m.inlineSlots}</p>}
        <ol tabIndex={0} aria-label={m.formulaChanges}>
          {formulas.map(({ id, first, second }) => <li key={id}>
            <dl>
              <dt>{m.earlier}</dt><dd><code>{firstLater ? second : first}</code></dd>
              <dt>{m.later}</dt><dd><code>{firstLater ? first : second}</code></dd>
            </dl>
          </li>)}
          {separate && <li>
            <p>{m.unpaired}</p>
            <dl>
              <dt>{m.earlier}</dt><dd>{group(firstLater ? secondGroup : firstGroup)}</dd>
              <dt>{m.later}</dt><dd>{group(firstLater ? firstGroup : secondGroup)}</dd>
            </dl>
          </li>}
        </ol>
      </details>}
    </div>
  );
}
