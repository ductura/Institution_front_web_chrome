"use client";

import { Fragment } from "react";

import { markedTextMessages as t } from "../../../shared/provenance/text-messages.hr";
import type { TextState } from "../../../shared/provenance/text-read";
import look from "../../look/look.module.css";
import sheet from "../../sheet/sheet.module.css";
import styles from "./Origin.module.css";

/**
 * The text of the work on paper, each part that was not typed over the line of its kind and with the kind in words.
 * Typed text carries no mark (D-127). Without a readable text there is no paper; "Nastanak po odlomcima" says why.
 */
export function OriginPaper({ state }: { state: TextState }) {
  if (state.kind !== "text") return null;
  const { text } = state;
  return (
    <section aria-labelledby="tekst-s-oznakama" className={styles.text}>
      <h2 id="tekst-s-oznakama" className={sheet.head}>{t.heading}</h2>
      <p className={look.quiet}>{t.revision(text.revision)}{text.marks.length === 0 && ` ${t.noMarksInText}`}</p>
      <div data-submitted-text="" className={`${sheet.sheet} ${styles.paper}`} role="region" aria-labelledby="tekst-s-oznakama" tabIndex={0}>
        {text.blocks.map((block) => {
          const Block = block.heading ? "h3" : "p";
          return (
            <Block key={block.id}>
              {block.runs.map((run, i) => run.kind === null || run.kind === "typed" ? run.text : (
                <Fragment key={i}><span data-origin={run.kind}>{run.text}</span><small> ({t.kind(run.kind)}) </small></Fragment>
              ))}
            </Block>
          );
        })}
      </div>
    </section>
  );
}
