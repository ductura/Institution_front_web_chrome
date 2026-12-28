import styles from "./MiniSheet.module.css";

const LINES = [21, 23, 19, 22, 23, 15];
/** About this many words fill one drawn line. */
const WORDS_PER_LINE = 300;

/** How many lines the sheet of a started work has; three while the words are not known. */
export const linesOf = (words: number | undefined) =>
  words === undefined ? 3 : Math.min(LINES.length, Math.max(1, Math.round(words / WORDS_PER_LINE)));

export type MiniKind = "cover" | "text" | "revision" | "sent" | "notice";

/** A work as a small sheet: a cover, a notice, as many lines as it has text, marked lines or a submitted text. The colour is its course's. */
export function MiniSheet({ kind, words }: { kind: MiniKind; words?: number | undefined }) {
  const n = kind === "notice" ? 3 : kind === "text" ? linesOf(words) : LINES.length;
  return (
    <svg className={styles.sheet} viewBox="0 0 30 42" aria-hidden="true">
      <path className={styles.page} d="M.6 0H24.5L30 5.5V41.4a.6.6 0 0 1-.6.6H.6A.6.6 0 0 1 0 41.4V.6A.6.6 0 0 1 .6 0Z" />
      <path className={styles.course} d="M4-1.5h4.4v10L6.2 6.7 4 8.5Z" />
      {kind === "cover" ? <path className={styles.title} d="M8 19.5h14M10.5 23.5h9" /> : (
        <>
          {kind === "revision" ? <path className={styles.mark} d="M3.5 21.6h23M3.5 25.2h17" /> : null}
          <path className={styles.title} d={`M4 13.5h${kind === "notice" ? 17 : 12}`} />
          <path className={styles.line} d={LINES.slice(0, n).map((w, i) => `M4 ${18 + i * 3.6}h${kind === "text" && i === n - 1 ? w * 0.6 : w}`).join("")} />
          {kind === "sent" ? <><circle className={styles.seal} cx="22.5" cy="33.5" r="5" /><path className={styles.tick} d="m20.2 33.6 1.6 1.6 3-3.2" /></> : null}
        </>
      )}
      {kind === "cover" ? <path className={styles.line} d="M11 35h8" /> : null}
      <path className={styles.fold} d="M24.5 0c.5 2 .4 3.7 0 5.5 1.8-.4 3.5-.5 5.5 0Z" />
    </svg>
  );
}
