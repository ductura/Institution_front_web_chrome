import { useId } from "react";
import styles from "./WritingView.module.css";

const symbols = [
  ["·", "Točka u sredini", "Razmak"],
  ["°", "Kružić", "Neprekidivi razmak"],
  ["→", "Strelica udesno", "Tabulator"],
  ["¶", "Znak odlomka", "Kraj odlomka"],
  ["¬", "Crtica s kukicom", "Meki rastavnik"],
  ["⌄", "Kvačica prema dolje", "Razmak nulte širine"],
] as const;

export function WritingMarksLegend() {
  const title = useId();
  return (
    <section className={styles.legend} aria-labelledby={title}>
      <h3 id={title}>Znakovi oblikovanja</h3>
      <dl>
        {symbols.map(([symbol, name, meaning]) => (
          <div key={symbol}>
            <dt><span role="img" aria-label={name}>{symbol}</span></dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
      <p>Ove se oznake vide samo na zaslonu. Ne ispisuju se.</p>
    </section>
  );
}
