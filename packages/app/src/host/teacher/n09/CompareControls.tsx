import { replayRichBlock } from "@/components/replay/replay-view";
import type { ChapterDifference } from "./chapter-differences";
import styles from "./CompareControls.module.css";
import { compareMessages as m } from "./compare.messages.hr";
import { n09Messages } from "./messages.hr";
import { sessionDate, type SessionSpan } from "./model";

type Place = NonNullable<ChapterDifference["places"]>["first"][number];

function location({ title, number, tex }: Place) {
  return <>{title === null ? m.start : m.heading(number, title)}
    <ul>{tex.map((t, i) => <li key={i}><code>{t}</code></li>)}</ul>
  </>;
}

// A standalone formula has a block id. Expressions in paragraphs or boxes
// have none, so their two lists describe snapshots, never individual pairs.
function formulaPlaces(shown: readonly ChapterDifference[], reverse: boolean) {
  const side = (name: "first" | "second") => shown.flatMap(c => c.places?.[name] ?? []).sort((a, b) => a.number - b.number);
  const early = side(reverse ? "second" : "first");
  const late = side(reverse ? "first" : "second");
  if (!early.length && !late.length) return null;
  const standalone = new Map(late.filter(p => p.type === "formula").map(p => [p.id, p]));
  const matched = new Set<string>();
  const pairs = early.flatMap(p => {
    const other = standalone.get(p.id);
    if (!other) return [];
    matched.add(p.id);
    return [<li key={p.id}><dl>
      <dt>{m.earlier}</dt><dd>{location(p)}</dd>
      <dt>{m.later}</dt><dd>{location(other)}</dd>
    </dl></li>];
  });
  const snapshots = (list: Place[], label: string) => list.length > 0 && <li><dl>
    <dt>{label}</dt>
    {list.map(p => <dd key={p.id}>{location(p)}</dd>)}
  </dl></li>;
  return <>
    {pairs}
    {snapshots(early.filter(p => !matched.has(p.id)), m.earlier)}
    {snapshots(late.filter(p => !matched.has(p.id)), m.later)}
  </>;
}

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
  const labels = new Map<string, number>();
  for (const { label } of chapters) if (label) labels.set(label, (labels.get(label) ?? 0) + 1);
  const changed = chapters.filter((c) => c.changed);
  const options = onlyChanged && changed.length > 0 ? changed : chapters;
  const option = (c: ChapterDifference, index: number) => c.label && labels.get(c.label)! > 1
    ? m.entry(c.label, index + 1) : c.label ?? m.start;
  const shown = chapter ? [chapter] : chapters;
  const places = formulaPlaces(shown, firstLater);
  const formulas = shown.flatMap(c => c.formulas.filter(f => f.sameChapter));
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
            {options.map((c, i) => <option key={c.key} value={c.key}>{option(c, i)}</option>)}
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
      {(formulas.length > 0 || separate || places) && <details className={styles.formulas}>
        <summary>{m.formulaChanges}</summary>
        {places && <p>{m.boundary}</p>}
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
          {places}
        </ol>
      </details>}
    </div>
  );
}
