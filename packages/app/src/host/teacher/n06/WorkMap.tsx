// NAST-2: the work map. A thin rail at the edge of the paper area with one tick per marked passage (placed by its height in the
// paper) and the same list as a dialog. Built on the marks the paper already has; the other kinds of marks (changes, replies,
// proofs) come with NAST-3 and need server data.
import { workFrameMessages as text } from "./messages.hr";
import styles from "./mentor.module.css";

export type WorkMark = { n: string; kind: string; top: number; quote: string };

export const MAP_KINDS = ["must", "sugg", "q", "praise"] as const;

const kindName = (kind: string): string => ({ must: text.mapMust, sugg: text.mapSugg, q: text.mapQ, praise: text.mapPraise } as Record<string, string>)[kind] ?? text.mapComment;

/** The rail: ticks at their share of the paper's height. Empty when there are no marks. */
export function WorkMapRail({ marks, height, onGo }: { marks: readonly WorkMark[]; height: number; onGo: (n: string) => void }) {
  if (marks.length === 0 || height <= 0) return null;
  return (
    <div className={styles.mapHost}>
      <ol className={styles.mapRail} aria-label={text.mapRail}>
        {marks.map((m) => (
          <li key={m.n} style={{ top: `${Math.min(100, Math.max(0, (m.top / height) * 100))}%` }}>
            <button type="button" data-kind={m.kind || undefined} aria-label={text.mapGo(m.n, kindName(m.kind))} title={`${m.n} ${kindName(m.kind)}`} onClick={() => onGo(m.n)} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The dialog body: the legend and one row per mark, in reading order. */
export function WorkMapList({ marks, onGo }: { marks: readonly WorkMark[]; onGo: (n: string) => void }) {
  const legend = MAP_KINDS.filter((k) => marks.some((m) => m.kind === k));
  return (
    <div className={styles.mapList}>
      {marks.length === 0 ? <p>{text.mapEmpty}</p> : (
        <>
          <p className={styles.mapLegend}>{legend.map((k) => <span key={k}><i data-kind={k} aria-hidden="true" />{kindName(k)}</span>)}</p>
          <ul>
            {marks.map((m) => (
              <li key={m.n}>
                <button type="button" onClick={() => onGo(m.n)}>
                  <i data-kind={m.kind || undefined} aria-hidden="true" />
                  <span><b>{m.n}</b> {kindName(m.kind)}<small>{m.quote}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
