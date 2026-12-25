"use client";

// "Odakle je tekst" (Daniel 24. 12. 2026.): a bar for each chapter, a part for each paragraph, in the colours of "Tijek pisanja".
// A row opens the replay at the chapter's first paragraph,
// a part where its own text came in. How the text came in, never who thought of it (D-317).
import { useEffect, useMemo, useState } from "react";

import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import type { TextCall, TextState } from "../../shared/provenance/text-read";
import type { ParagraphAt } from "../work-overview/change-at";
import kinds from "../work-overview/kinds.module.css";
import Bar from "./Bar";
import { chaptersOf, COUNTED, paragraphsBy, printed } from "./chapters";
import { originMessages as m } from "./messages.hr";
import WayIcon from "./WayIcon";
import styles from "./origin.module.css";

export default function TextOrigin({ documentId, call, replayHref, replayOrigin = "summary", plain = false, paragraphAt }: {
  documentId: string; call: TextCall; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  paragraphAt?: ParagraphAt;
}) {
  const [state, setState] = useState<TextState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    void call(documentId).then((read) => { if (live) setState(read); });
    return () => { live = false; };
  }, [call, documentId, attempt]);
  const chapters = useMemo(() => (state.kind === "text" ? chaptersOf(state.text) : []), [state]);
  const onPaper = printed(chapters);
  const longest = Math.max(1, ...chapters.map((c) => c.size));
  const count = paragraphsBy(chapters);
  return (
    <section className={`${plain ? styles.plain : `panel ${styles.card}`} ${kinds.kinds}`} aria-labelledby="odakle-je-tekst" aria-busy={state.kind === "loading" || undefined}>
      <header className={styles.head}>
        <h2 id="odakle-je-tekst">{m.title}</h2>
        {chapters.length > 0 && (
          <ul className={styles.legend}>
            {chapters.some((c) => c.paragraphs.some((p) => p.pieces.some((x) => x.way === "type"))) && <li data-kind="type"><WayIcon way="type" />{m.way.type}</li>}
            {COUNTED.filter((way) => count.has(way)).map((way) => <li key={way} data-kind={way}><WayIcon way={way} />{m.way[way]} <b>{count.get(way)}</b></li>)}
            {count.has("none") && <li data-kind="none"><i />{m.way.none}</li>}
          </ul>
        )}
      </header>
      {state.kind === "text" && chapters.length > 0 ? <>
        <ul className={styles.chapters}>{chapters.map((chapter) => {
          const own = paragraphsBy([chapter]);
          const title = chapter.title ?? (chapters.length === 1 ? m.whole : m.start);
          const first = chapter.paragraphs[0]!.id;
          const said = <span className="visually-hidden"> {chapter.words}{m.words(chapter.words)}{COUNTED.filter((way) => own.has(way)).map((way) => `, ${m.in(m.way[way], own.get(way)!)}`)}</span>;
          return <li key={first} className={styles.row} data-print-hide={onPaper.has(chapter) ? undefined : ""}>
            {replayHref === null ? <span className={styles.name}>{title}{said}</span>
              : <a className={styles.name} href={replayLink(replayHref, replayOrigin, { kind: "paragraph", id: first })}>{title}{said}</a>}
            <Bar chapter={chapter} width={(chapter.size / longest) * 100} replayHref={replayHref} from={replayOrigin} paragraphAt={paragraphAt} />
            <span className={styles.words} aria-hidden="true">{chapter.words}</span>
          </li>;
        })}</ul>
        {onPaper.size < chapters.length && <p className={`${styles.quiet} ${styles.onPaper}`}>{m.otherChapters(chapters.length - onPaper.size)}</p>}
        <p className={styles.quiet}>{m.part} {replayHref !== null && <span data-print-hide>{m.open} </span>}{m.hint}</p>
      </> : (
        <p className={styles.quiet} role="status">{state.kind === "loading" ? m.loading : state.kind === "notSubmitted" ? m.notSubmitted : state.kind === "noRanges" || state.kind === "text" ? m.noRanges : m.unavailable}</p>
      )}
      {state.kind === "unavailable" && <button type="button" className="btn secondary" onClick={() => setAttempt((n) => n + 1)}>{m.retry}</button>}
    </section>
  );
}
