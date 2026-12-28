/**
 * SVI-ALATI: the small sheet beside the list, what comes out of a tool on the paper of the work: its own type, titles of
 * tables and pictures where the faculty puts them, tables with lines. Invented text, never the student's. A tool without
 * a drawing has none. Decorative: the sentence beside it (tool-about.ts) says the same.
 */
import type { CSSProperties, ReactNode } from "react";

import { USUAL_CAPTIONS, type CaptionPlaces } from "../../../../packages/app/src/host/editor/page-format/caption-places";
import { toolKey } from "./tool-key";
import styles from "./tool-sheets.module.css";

/** Text that is there but not what the drawing is about. */
const Bars = ({ of }: { of: readonly number[] }) => <>{of.map((width, at) => <i key={at} className={styles.bar} style={{ width: `${width}%` }} />)}</>;
const Hit = ({ children }: { children: ReactNode }) => <em className={styles.hit}>{children}</em>;
/** One sentence of a work with the tool's trace on some of its words. */
const words = (mark: (text: string) => ReactNode) => <><Bars of={[100, 96]} /><p>Lokalni mediji tijekom kampanje {mark("češće prenose izjave")} nego što ih provjeravaju.</p><Bars of={[100, 88, 60]} /></>;
const letter = (before: string, mark: ReactNode, after: string) => <><Bars of={[100, 92]} /><p>{before}{mark}{after}</p><Bars of={[100, 96, 54]} /></>;
const framed = (caption: string, above: boolean, body: ReactNode) => <>{above ? <p className={styles.caption}>{caption}</p> : null}{body}{above ? null : <p className={styles.caption}>{caption}</p>}</>;

const table = (places: CaptionPlaces) => <><Bars of={[100, 72]} />{framed("Tablica 1. Objave po mjesecima", places.table === "above", (
  <table><thead><tr><th>Mjesec</th><th>Objave</th><th>Udio</th></tr></thead><tbody><tr><td>Rujan</td><td>42</td><td>31 %</td></tr><tr><td>Listopad</td><td>93</td><td>69 %</td></tr></tbody></table>
))}</>;
const picture = (places: CaptionPlaces) => framed("Slika 1. Broj objava po tjednima", places.figure === "above", (
  <svg className={styles.picture} viewBox="0 0 284 118" aria-hidden="true"><path d="M8 8v102h268" />{[34, 52, 46, 71, 84, 63, 92].map((height, at) => <rect key={at} x={22 + at * 36} y={110 - height} width="22" height={height} />)}</svg>
));
const footnote = <><Bars of={[100]} /><p>Lokalni mediji tijekom kampanje češće prenose izjave nego što ih provjeravaju.<sup><Hit>1</Hit></sup></p><Bars of={[100, 64]} />
  <div className={styles.note}><sup><Hit>1</Hit></sup> Prema analizi objava u razdoblju od rujna do studenoga.</div></>;
const list = (kind: "ul" | "ol") => { const Tag = kind; return <><Bars of={[100, 58]} /><Tag><li>pregled objava</li><li>razgovori s urednicima</li><li>usporedba s 2021. godinom</li></Tag><Bars of={[100, 74]} /></>; };
const heading = (text: string, sub?: string) => <><Bars of={[100, 46]} /><h4>{text}</h4>{sub ? <h5>{sub}</h5> : null}<Bars of={sub ? [100, 96] : [100, 96, 88, 40]} /></>;
const quote = <><Bars of={[100, 62]} /><blockquote>Provjera izjave traži vrijeme koje mala redakcija u kampanji često nema (Horvat, 2021: 48).</blockquote><Bars of={[100, 90, 48]} /></>;

const SHEETS: Readonly<Record<string, ReactNode | ((places: CaptionPlaces) => ReactNode)>> = {
  footnote, toFootnote: footnote, table, toTable: table, image: picture,
  xref: <><Bars of={[100, 92]} /><p>Broj objava naglo raste u listopadu (<Hit>vidi Tablicu 1</Hit>), a zatim se ustaljuje.</p><Bars of={[100, 96, 70]} /></>,
  "sample:math": <><Bars of={[100, 70]} /><p className={styles.formula}><span><i>p</i> = <span className={styles.fraction}><i>n</i><i>N</i></span> · 100</span><span>(1)</span></p><Bars of={[100, 94, 52]} /></>,
  "sample:inline": letter("Udio provjerenih izjava ", <Hit><i>p</i> = <i>n</i> / <i>N</i></Hit>, " računa se za svaki medij posebno."),
  "sample:chem": <><Bars of={[100, 70]} /><p className={styles.formula}><span>2 H<sub>2</sub> + O<sub>2</sub> → 2 H<sub>2</sub>O</span></p><Bars of={[100, 94, 52]} /></>,
  "sample:code": <><Bars of={[100, 58]} /><pre>{"for objava in objave:\n    if objava.izvor:\n        provjerene += 1"}</pre><Bars of={[100, 76]} /></>,
  "sample:pageBreak": <><Bars of={[100, 92, 44]} /><hr /><h4>2. Metodologija</h4><Bars of={[100, 96]} /></>,
  sheetToc: <><h4>Sadržaj</h4><ol className={styles.toc}>{[["1. Uvod", "1"], ["2. Metodologija", "4"], ["2.1. Uzorak", "5"], ["3. Rezultati", "9"], ["Literatura", "21"]].map(([name, page]) => <li key={name}><span>{name}</span><i /><span>{page}</span></li>)}</ol></>,
  "sample:cover": <div className={styles.cover}><span>Sveučilište i fakultet</span><strong>Lokalni mediji u kampanji</strong><span>Završni rad</span><small>Mjesto i godina</small></div>,
  cite: <><Bars of={[100, 92]} /><p>Mala redakcija u kampanji nema vremena za provjeru svake izjave <Hit>(Horvat, 2021: 48)</Hit>.</p><Bars of={[100, 96, 66]} /></>,
  "sample:bibliography": <><h4>Literatura</h4><p className={styles.source}>Horvat, A. (2021). <i>Mediji i izbori.</i> Zagreb: Naklada.</p><p className={styles.source}>Kovač, M. (2019). Lokalne redakcije. <i>Medijski ogledi</i>, 4(2), 41–58.</p></>,
  chapter: heading("2. Metodologija"), heading2: heading("2. Metodologija"), heading3: heading("2. Metodologija", "2.1. Uzorak"),
  bulletItem: list("ul"), numberedList: list("ol"), quote, toQuote: quote,
  bold: words((text) => <strong>{text}</strong>), italic: words((text) => <i>{text}</i>), underline: words((text) => <u>{text}</u>), "sample:strike": words((text) => <s>{text}</s>),
  "sample:highlight": words((text) => <mark>{text}</mark>), "sample:clean": words((text) => text),
  "sample:sub": letter("Koncentracija CO", <sub><Hit>2</Hit></sub>, " u zraku raste tijekom sezone grijanja."),
  "sample:sup": letter("Prostor ima površinu od 24 m", <sup><Hit>2</Hit></sup>, " i dva prozora."),
  caseUp: words((text) => text.toLocaleUpperCase("hr")),
  hole: <><Bars of={[100, 92]} /><p>U uzorku je bilo <Hit>[?]</Hit> objava iz triju lokalnih medija.</p><Bars of={[100, 96, 58]} /></>,
  "sample:link": words((text) => <u className={styles.link}>{text}</u>),
  comment: words((text) => <mark data-comment="">{text}</mark>),
};

/** The drawing of a tool, or none. `font` is the type the work itself is written in. */
export function toolSheet(id: string, { font, places = USUAL_CAPTIONS }: { font?: string; places?: CaptionPlaces }): ReactNode {
  const made = SHEETS[toolKey(id)];
  if (!made) return undefined;
  const style: CSSProperties | undefined = font ? { fontFamily: font } : undefined;
  return <div className={styles.page} style={style}>{typeof made === "function" ? (made as (places: CaptionPlaces) => ReactNode)(places) : made}</div>;
}
