"use client";

// "Odakle je tekst" (Daniel 24. 12. 2026.): a bar for each chapter, a part for each paragraph, in the colours of "Tijek pisanja".
// A row opens the replay at the chapter's first paragraph. How the text came in, never who thought of it (D-317).
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { countHr } from "../../../../../../src/lib/i18n/hr";
import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import type { TextCall, TextState } from "../../shared/provenance/text-read";
import { KindIcon } from "../n09/KindIcon";
import { EventIcon } from "../work-overview/EventIcon";
import kinds from "../work-overview/kinds.module.css";
import { chaptersOf, COUNTED, paragraphsBy, type Way } from "./chapters";
import { originMessages as m } from "./messages.hr";
import styles from "./origin.module.css";

function WayIcon({ way, size }: { way: Way; size?: number }) {
  if (way === "none") return null;
  if (way === "type") return <KindIcon name="type" size={size} />;
  return way === "other" ? <KindIcon name="add" size={size} /> : <EventIcon kind={way} />;
}

export default function TextOrigin({ documentId, call, replayHref, replayOrigin = "summary", plain = false, legendLinks = false }: {
  documentId: string; call: TextCall; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  /** Each way of the legend leads to the first paragraph that came in that way. */
  legendLinks?: boolean;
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
  const longest = Math.max(1, ...chapters.map((c) => c.size));
  const count = paragraphsBy(chapters);
  /** A way of the legend: a link to its first paragraph, where asked and where there is one. */
  const legend = (way: Way, words: ReactNode) => {
    const found = legendLinks && replayHref !== null
      ? chapters.flatMap((c) => c.paragraphs).find((p) => p.pieces.some((x) => x.way === way)) : undefined;
    return found === undefined ? words
      : <a href={replayLink(replayHref!, replayOrigin, { kind: "paragraph", id: found.id })} title={m.showPlace}>{words}</a>;
  };
  return (
    <section className={`${plain ? styles.plain : `panel ${styles.card}`} ${kinds.kinds}`} aria-labelledby="odakle-je-tekst" aria-busy={state.kind === "loading" || undefined}>
      <header className={styles.head}>
        <h2 id="odakle-je-tekst">{m.title}</h2>
        {chapters.length > 0 && (
          <ul className={styles.legend}>
            {chapters.some((c) => c.paragraphs.some((p) => p.pieces.some((x) => x.way === "type"))) && <li data-kind="type">{legend("type", <><WayIcon way="type" />{m.way.type}</>)}</li>}
            {COUNTED.filter((way) => count.has(way)).map((way) => <li key={way} data-kind={way}>{legend(way, <><WayIcon way={way} />{m.way[way]} <b>{countHr(count.get(way)!, "odlomak", "odlomka", "odlomaka")}</b></>)}</li>)}
            {count.has("none") && <li data-kind="none"><i />{m.way.none}</li>}
          </ul>
        )}
      </header>
      {state.kind === "text" && chapters.length > 0 ? <>
        <ul className={styles.chapters}>{chapters.map((chapter) => {
          const own = paragraphsBy([chapter]);
          const row = <>
            <span className={styles.name}>{chapter.title ?? (chapters.length === 1 ? m.whole : m.start)}</span>
            <span className={styles.bar} aria-hidden="true">
              <span style={{ width: `${(chapter.size / longest) * 100}%` }}>{chapter.paragraphs.map((p) => (
                <span key={p.id} className={styles.paragraph} style={{ flexGrow: p.size }}>
                  {p.pieces.map((piece, i) => <i key={i} data-kind={piece.way} style={{ flexGrow: piece.size }}>{piece.way !== "type" && <WayIcon way={piece.way} size={16} />}</i>)}
                </span>
              ))}</span>
            </span>
            <span className={styles.words}>{chapter.words}<span className="visually-hidden">{m.words(chapter.words)}{COUNTED.filter((way) => own.has(way)).map((way) => `, ${m.in(m.way[way], own.get(way)!)}`)}</span></span>
          </>;
          const first = chapter.paragraphs[0]!.id;
          return <li key={first}>{replayHref === null ? <div className={styles.row}>{row}</div>
            : <a className={styles.row} href={replayLink(replayHref, replayOrigin, { kind: "paragraph", id: first })}>{row}</a>}</li>;
        })}</ul>
        <p className={styles.quiet}>{m.derived} {m.hint}</p>
      </> : (
        <p className={styles.quiet} role="status">{state.kind === "loading" ? m.loading : state.kind === "notSubmitted" ? m.notSubmitted : state.kind === "noRanges" || state.kind === "text" ? m.noRanges : m.unavailable}</p>
      )}
      {state.kind === "unavailable" && <button type="button" className="btn secondary" onClick={() => setAttempt((n) => n + 1)}>{m.retry}</button>}
    </section>
  );
}
