"use client";

// PODUDARNOST: what stands beside a chosen place (why it is marked, what was replaced, how to put it right, the record
// of the source) and the places to look at first (explain.ts).
import { useEffect, useRef, useState } from "react";

import type { SimilarityReport as Report } from "../../../../../../src/client/work-similarity";
import { changes, important, sourceRecord, wording } from "./explain";
import { similarityMessages as messages } from "./messages.hr";
import type { NumberedSource, Place } from "./model";
import styles from "./similarity.module.css";

const t = messages.explain;
const SHOWN = 6;

export function Why({ text, place, counted }: { text: string; place: Place; counted: boolean }) {
  const { same, total, ordered } = wording(text, place);
  const replaced = (changes(text, place) ?? []).filter(({ work, source }) => work !== "" && source !== "");
  return <div className={styles.why} data-similarity-why="">
    <p><strong>{t.why}</strong> {t.words(same, total, ordered)} {place.category === "correctly-cited" && counted ? t.citedCounts : messages.categories[place.category].about}</p>
    {replaced.length > 0 && <>
      <h3>{t.replaced}</h3>
      <ul>{replaced.slice(0, SHOWN).map(({ work, source }, i) => <li key={i}><span>{messages.inWork}: <mark>{work}</mark></span> <span>{messages.inSource}: <mark>{source}</mark></span></li>)}</ul>
      {replaced.length > SHOWN && <p className={styles.quiet}>{t.more(replaced.length - SHOWN)}</p>}
    </>}
  </div>;
}

/** Not offered for a correct citation: there is nothing to put right. */
export function Fix({ place, source }: { place: Place; source: NumberedSource }) {
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLParagraphElement>(null);
  useEffect(() => setCopied(false), [source.id]);
  if (place.category === "correctly-cited") return null;
  const record = sourceRecord(source, t.day(new Date()));
  // Without the clipboard the record is selected, so it can be taken with the keys.
  const take = () => navigator.clipboard?.writeText(record!).then(() => setCopied(true), select) ?? select();
  const select = () => { if (field.current) window.getSelection()?.selectAllChildren(field.current); };
  return <details className={styles.fix}>
    <summary>{t.fix}</summary>
    <p>{t.fixes[place.category]}</p>
    {record !== null && <>
      <h3>{t.record}</h3>
      <p ref={field} className={styles.record}>{record}</p>
      <p><button type="button" className={styles.act} onClick={() => void take()}>{t.take}</button> <span role="status">{copied && t.taken}</span></p>
      <p className={styles.quiet}>{t.recordHint}</p>
    </>}
  </details>;
}

export function First({ report, places, chosen, onChoose }: { report: Report; places: readonly Place[]; chosen: number | null; onChoose: (index: number) => void }) {
  const list = important(places);
  if (list.length < 2) return null;
  return <section className={styles.lead} aria-labelledby="podudarnost-prvo" data-similarity-first-places="">
    <h2 id="podudarnost-prvo">{t.first}</h2>
    <p className={styles.quiet}>{t.firstAbout}</p>
    <ol>{list.map((place) => <li key={place.index}>
      <button type="button" aria-pressed={place.index === chosen} onClick={() => onChoose(place.index)}>
        <span className={styles.number}>{place.number}</span>
        <span>{report.text.slice(place.start, place.end)}<small>{messages.categories[place.category].name}, {messages.words(place.words)}</small></span>
      </button></li>)}</ol>
  </section>;
}
