"use client";

import { useEffect, useRef, useState } from "react";
import { ReviewIcon } from "../overview/ReviewIcon";
import { foldSearch } from "@ductura/ui";
import { peerReviewText } from "./messages.hr";
import { grouped } from "./model";
import type { WorkView } from "./read";
import css from "./Writing.module.css";

const t = peerReviewText.work;
type Props = {
  work: WorkView; wide: boolean; onWide: () => void;
  /** The paragraphs some field is tied to. */
  linked: ReadonlySet<number>;
  /** Ties a paragraph to the open field; absent when nothing can be written. */
  onLink?: ((n: number) => void) | undefined;
};

/** The anonymous work on its sheet, with a search, the size of the text and the full width. */
export function WorkPane({ work, wide, onWide, linked, onLink }: Props) {
  const [zoom, setZoom] = useState(100);
  const [query, setQuery] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const sheet = useRef<HTMLDivElement>(null);
  const items = grouped(work.document.blocks);
  const needle = foldSearch(query ?? "").trim();
  const hits = needle ? items.flatMap((item, i) => foldSearch(item.kind === "list" ? item.items.join(" ") : item.block.text).includes(needle) ? [i] : []) : [];
  const current = hits.length ? hits[at % hits.length] : undefined;
  useEffect(() => {
    if (current !== undefined) sheet.current?.children[current]?.scrollIntoView?.({ block: "nearest" });
  }, [current]);
  const move = (step: number) => { if (hits.length) setAt((at + step + hits.length) % hits.length); };
  let paragraph = 0;
  return <section className={css.doc}>
    <div className={css.bar}>
      <h2 id="recenzija-rad">{t.paper}</h2>
      <div className={css.zoom}>
        {wide && <button type="button" className={css.back} onClick={onWide}><ReviewIcon name="back" />{t.shrink}</button>}
        <button type="button" aria-label={t.find} title={t.find} aria-expanded={query !== null} onClick={() => { setQuery(query === null ? "" : null); setAt(0); }}><ReviewIcon name="search" /></button>
        <button type="button" aria-label={t.smaller} title={t.smaller} disabled={zoom <= 80} onClick={() => setZoom(zoom - 10)}>−</button>
        <button type="button" aria-label={t.fit} title={t.fit} onClick={() => setZoom(100)}>{zoom} %</button>
        <button type="button" aria-label={t.larger} title={t.larger} disabled={zoom >= 160} onClick={() => setZoom(zoom + 10)}>+</button>
        {!wide && <button type="button" aria-label={t.expand} title={t.expand} onClick={onWide}><ReviewIcon name="expand" /></button>}
      </div>
    </div>
    {query !== null && <div className={css.lookup}>
      <input type="search" autoFocus aria-label={t.find} placeholder={t.find} value={query} onChange={e => { setQuery(e.target.value); setAt(0); }}
        onKeyDown={e => {
          if (e.key === "Enter") { e.preventDefault(); move(e.shiftKey ? -1 : 1); }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setQuery(null); }
        }} />
      <span role="status">{needle && t.found.replace("{n}", String(hits.length ? at % hits.length + 1 : 0)).replace("{all}", String(hits.length))}</span>
      <button type="button" aria-label={t.before} disabled={!hits.length} onClick={() => move(-1)}><ReviewIcon name="left" /></button>
      <button type="button" aria-label={t.after} disabled={!hits.length} onClick={() => move(1)}><ReviewIcon name="right" /></button>
    </div>}
    <div className={css.scroll} role="region" aria-labelledby="recenzija-rad" tabIndex={0}>
      <article className={css.sheet} aria-label={t.textTitle} data-submitted-text="" style={{ "--zoom": zoom + "%" } as React.CSSProperties}>
        <div ref={sheet} className={css.text} data-testid="anonymous-work">
          {items.length === 0 && <p>{t.emptyDocument}</p>}
          {items.map((item, i) => {
            const found = i === current || undefined;
            if (item.kind === "list") return <ul key={i} data-found={found}>{item.items.map((text, j) => <li key={j}>{text}</li>)}</ul>;
            const { kind, text } = item.block;
            if (kind === "heading") return <h3 key={i} data-found={found}>{text}</h3>;
            if (kind === "quote") return <blockquote key={i} data-found={found}><p>{text}</p></blockquote>;
            if (!work.moderated) return <p key={i} data-found={found}>{text}</p>;
            const n = ++paragraph;
            return <p key={i} className={css.paragraph} data-found={found} data-current={linked.has(n) || undefined}>
              {onLink ? <button type="button" aria-label={peerReviewText.moderation.link.replace("{n}", String(n))} aria-pressed={linked.has(n)} onClick={() => onLink(n)}>{n}</button> : <b>{n}</b>}
              <span>{text}</span>
            </p>;
          })}
        </div>
      </article>
    </div>
  </section>;
}
