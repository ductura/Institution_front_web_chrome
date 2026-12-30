// The five figures at the top of "Sažetak procesa": a small picture, the value and a few words. Facts, never a verdict: no
// figure has a warning colour, and one that was not read says so and has no picture.
import type { ReactNode } from "react";

import { indicatorNotes as meaning } from "../../shared/work-review/indicator-notes.hr";
import { KindIcon } from "../n09/KindIcon";
import { workDigestMessages as t } from "./messages.hr";
import { explanationId } from "./links";
import { INDICATORS, type Glance, type IndicatorId } from "./model";
import styles from "./glance.module.css";

const nf = new Intl.NumberFormat("hr-HR");
/** The most dots a picture draws; past it the value alone says how many. */
const MOST = 24;

/** The words against the wanted range: the range is the lighter part of the line, the work is the mark. */
function Range({ words }: { words: NonNullable<Glance["words"]> }) {
  const { count, min, max } = words;
  if (min === null && max === null) return null;
  const scale = Math.max((max ?? min ?? 0) * 1.25, count * 1.05, 1);
  const x = (n: number) => (n / scale) * 100;
  return (
    <svg viewBox="0 0 100 12" preserveAspectRatio="none" className={styles.range}>
      <rect x={0} y={4} width={100} height={4} data-part="line" />
      <rect x={x(min ?? 0)} y={4} width={x(max ?? scale) - x(min ?? 0)} height={4} data-part="wanted" />
      <rect x={Math.min(98.5, x(count))} y={0} width={1.5} height={12} data-part="mark" />
    </svg>
  );
}

const Dots = ({ full, open = 0 }: { full: number; open?: number }) => (
  full + open === 0 || full + open > MOST ? null : <span className={styles.dots}>{Array.from({ length: full + open }, (_, i) => <i key={i} data-open={i >= full || undefined} />)}</span>
);

function Lengths({ sessions }: { sessions: readonly number[] }) {
  const longest = Math.max(1, ...sessions);
  return sessions.length === 0 || sessions.length > MOST ? null
    : <span className={styles.dots}>{sessions.map((m, i) => <i key={i} data-long="" style={{ flexGrow: 0.3 + m / longest }} />)}</span>;
}

export type GlanceLinks = Partial<Record<IndicatorId, `#${string}`>> & { definitions?: boolean };

export default function GlanceRow({ glance, time, sessions, links }: { glance: Glance; time: string | null; sessions: string; links?: GlanceLinks }) {
  const { words, sources, deviations, gaps } = glance;
  const figures: Record<IndicatorId, { value: string | null; note: string; picture: ReactNode }> = {
    words: { value: words === null ? null : nf.format(words.count), picture: words === null ? null : <Range words={words} />,
      note: words === null ? t.glance.words : t.glance.wanted(words.min === null ? null : nf.format(words.min), words.max === null ? null : nf.format(words.max)) },
    time: { value: time, note: t.glance.time(sessions), picture: <Lengths sessions={glance.sessions} /> },
    sources: { value: sources === null ? null : t.glance.sourcesOf(sources.cited, sources.listed), note: t.glance.sources,
      picture: sources === null ? null : <Dots full={sources.cited} open={sources.listed - sources.cited} /> },
    lekta: { value: deviations === null ? null : deviations === 0 ? t.glance.fine : t.glance.look(deviations), note: t.glance.lekta,
      picture: deviations === null ? null : deviations === 0 ? <KindIcon name="check" size={16} /> : <Dots full={0} open={deviations} /> },
    record: { value: gaps === 0 ? t.glance.whole : t.glance.gaps(gaps), note: t.glance.record,
      picture: <span className={styles.record}>{Array.from({ length: Math.min(gaps, MOST) + 1 }, (_, i) => <i key={i} />)}</span> },
  };
  return (
    <ul className={styles.glance} aria-label={t.listLabel}>
      {INDICATORS.map((id) => (
        <li key={id} data-figure={id}>
          <span className={styles.picture} aria-hidden="true">{figures[id].picture}</span>
          <b data-missing={figures[id].value === null || undefined}>{figures[id].value === null ? t.glance.missing
            : links?.[id] === undefined ? figures[id].value : <a href={links[id]} data-jump="" aria-label={`${figures[id].value}, ${t.title[id]}`}>{figures[id].value}</a>}</b>
          <span>{links?.definitions && figures[id].value !== null && (id === "words" || id === "time")
            ? <a href={`#${explanationId(id)}`} data-jump="" aria-label={`${figures[id].note}, ${t.meaning}`}>{figures[id].note}</a>
            : figures[id].note}</span>
          {figures[id].value !== null && <span className="meta" data-meaning={id}>{meaning[id]}</span>}
        </li>
      ))}
    </ul>
  );
}
