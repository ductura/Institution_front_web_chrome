"use client";

import { useRef, type ReactNode } from "react";
import { Button, Dialog, KeyValueList } from "@ductura/ui";

import { fontText, marginsText, numbersText, paperSize, spacingText, textSize, typeSize } from "./format-text";
import { pagesMessages as t } from "./messages.hr";
import { pageNumbers } from "./page-label";
import { PAGE_HEIGHT_CM, PAGE_WIDTH_CM, textWidthCm, type PageFormat } from "./page-format";
import styles from "./PageRuler.module.css";

type Props = { format: PageFormat; onClose: () => void; children?: ReactNode };

/** Centimetres on paper, independent of the screen width or current zoom. The
 * caption and the margin row carry the same measurements for screen readers. */
function PageRuler({ format }: { format: PageFormat }) {
  const start = format.margins.left;
  const end = PAGE_WIDTH_CM - format.margins.right;
  return (
    <figure className={styles.ruler}>
      <figcaption className={styles.sizes}>
        <span>{t.paper} <strong>{paperSize}</strong></span>
        <span>{t.textArea} <strong>{textSize(format)}</strong></span>
      </figcaption>
      <div aria-hidden="true" className={styles.axis}>
        {Array.from({ length: 8 }, (_, i) => <span key={i}>{i * 3}</span>)}
      </div>
      <svg className={styles.scale} viewBox={`0 0 ${PAGE_WIDTH_CM} 2`} preserveAspectRatio="none" aria-hidden="true">
        <rect width={PAGE_WIDTH_CM} height="2" fill="currentColor" opacity=".1" />
        <rect x={start} width={textWidthCm(format)} height="2" className={styles.range} />
        {Array.from({ length: PAGE_WIDTH_CM * 2 + 1 }, (_, i) =>
          <path key={i} d={`M${i / 2} 0v${i % 6 === 0 ? 1 : i % 2 === 0 ? 0.65 : 0.35}`}
            stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        <path d={`M${start} 0v2M${end} 0v2`} className={styles.markers} vectorEffect="non-scaling-stroke" />
      </svg>
      <small>{t.marginGuide}</small>
    </figure>
  );
}

/** Illustrative A4 sequence, sharing the live sheet's numbering rules. */
function PageEnds({ format }: { format: PageFormat }) {
  const { toc, labels } = pageNumbers(1, 1, format, true, true);
  const fromIntro = format.numberStart === "intro";
  const pages = [
    { title: t.coverTitle, number: !fromIntro && format.known.numbering ? 1 : null },
    { title: t.tocPage, number: toc },
    { title: fromIntro ? t.introPage : t.bodyPage, number: labels[0] },
  ];
  const m = format.margins;
  const cm = (n: number) => String(n).replace(".", ",") + " cm";
  return (
    <details className={styles.ends}>
      <summary>{t.pageEnds}</summary>
      <p>{t.pageExample}</p>
      <div className={styles.sizes}>
        <span>{t.pageHeader} <strong>{cm(m.top)}</strong></span>
        <span>{t.pageFooter} <strong>{cm(m.bottom)}</strong></span>
      </div>
      <div className={styles.examples}>
        {pages.map(({ title, number }) => (
          <figure key={title}>
            <div className={styles.paper} aria-hidden="true" style={{
              gridTemplateRows: `minmax(8px, ${m.top}fr) ${PAGE_HEIGHT_CM - m.top - m.bottom}fr minmax(18px, ${m.bottom}fr)`,
              paddingInline: `${100 * m.left / PAGE_WIDTH_CM}% ${100 * m.right / PAGE_WIDTH_CM}%`,
            }}>
              <span className={styles.lines} />
              <b data-align={format.numberPosition}>{number}</b>
            </div>
            <figcaption>{title}
              {number == null ? <span>{t.noNumber}</span> : <span className={styles.spoken}> {number}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </details>
  );
}

/** Read-only: the page format comes from the faculty rules and the student cannot change it. */
export function PageFormatDialog({ format, onClose, children }: Props) {
  const profile = useRef<HTMLParagraphElement>(null);
  const origin = (known: boolean) => <small className={styles.origin}>{known ? t.fromRules : t.general}</small>;
  const row = (id: string, label: string, text: string, known: boolean) =>
    ({ id, label, value: <>{text} {origin(known)}</> });
  return (
    <Dialog open initialFocus={profile} title={t.formatTitle} onClose={onClose} actions={<Button onClick={onClose}>{t.close}</Button>}>
      <p ref={profile} tabIndex={-1}><strong>{format.label || t.noProfile}</strong><br />{t.formatNote}</p>
      <PageRuler format={format} />
      <KeyValueList items={[
        ...(format.known.font === format.known.size
          ? [row("font", t.font, fontText(format), format.known.font)]
          : [row("font", t.font, format.font, format.known.font), row("size", t.size, typeSize(format), format.known.size)]),
        row("spacing", t.spacing, spacingText(format), format.known.spacing),
        row("margins", t.margins, marginsText(format), format.known.margins),
        row("numbers", t.numbers, numbersText(format), format.known.numbering),
      ]} />
      <PageEnds format={format} />
      {children}
      {format.numberStart === "intro" && <p>{t.introGuide}</p>}
      {format.sources.length > 0 && <>
        <h3>{t.rulesHeading}</h3>
        <ul>{format.sources.map((source) => <li key={source}>{source}</li>)}</ul>
      </>}
      <p>{t.breakNote}</p>
    </Dialog>
  );
}
