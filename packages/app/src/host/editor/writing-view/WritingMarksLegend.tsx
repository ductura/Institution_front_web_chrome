import { useId } from "react";
import styles from "./WritingView.module.css";

const symbols = [
  ["space", "Točka u sredini", "Razmak"],
  ["fixed", "Kružić", "Neprekidivi razmak"],
  ["tab", "Strelica udesno", "Tabulator"],
  ["end", "Znak odlomka", "Kraj odlomka"],
  ["line-break", "Povratna strelica", "Prijelom retka"],
  ["page-break", "Isprekidana crta", "Prijelom stranice"],
  ["soft-hyphen", "Crtica s kukicom", "Meki rastavnik"],
  ["fixed-hyphen", "Tilda", "Neprekidiva crtica"],
  ["zero-width", "Kvačica prema dolje", "Razmak nulte širine"],
] as const;

export function WritingMarksLegend() {
  const title = useId();
  return (
    <section className={styles.legend} aria-labelledby={title}>
      <h3 id={title}>Znakovi oblikovanja</h3>
      <dl>
        {symbols.map(([symbol, name, meaning]) => (
          <div key={symbol}>
            <dt><span role="img" aria-label={name} data-mark-example={symbol} /></dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
      <p>Ove se oznake vide samo na zaslonu. Ne ispisuju se.</p>
    </section>
  );
}
