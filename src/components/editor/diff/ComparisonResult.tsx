"use client";

import { DiffView } from "@ductura/ui";
import { useRef, useState } from "react";

import { OglEmpty, OglIcon, OglNote, oglStyles } from "../ogl-dialog/parts";
import { SideBySide } from "./SideBySide";
import styles from "./SubmissionComparisonDialogs.module.css";
import { countWords, type Comparison } from "./comparison-read";
import { comparisonHr as t } from "./messages.hr";

const wrap = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

type Block = Comparison["blocks"][number];

/** With the switch on, each run of unchanged blocks becomes one count; deleted and replaced blocks stay as they are. */
function groupBlocks(blocks: readonly Block[], onlyChanges: boolean): (Block | { hidden: number })[] {
  if (!onlyChanges) return [...blocks];
  const out: (Block | { hidden: number })[] = [];
  for (const block of blocks) {
    const last = out[out.length - 1];
    if (block.change !== "unchanged") out.push(block);
    else if (last !== undefined && "hidden" in last) last.hidden += 1;
    else out.push({ hidden: 1 });
  }
  return out;
}

export function ComparisonResult({ comparison, onlyChanges, fromLabel, toLabel }: {
  comparison: Comparison; onlyChanges: boolean; fromLabel?: string; toLabel?: string;
}) {
  const { blocks } = comparison;
  const { addedWords, removedWords } = countWords(comparison);
  const changed = blocks.some(({ change }) => change !== "unchanged");
  const [side, setSide] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closeSide = () => { setSide(false); requestAnimationFrame(() => opener.current?.focus()); };
  return (
    <>
      <OglNote role="status">{t.added(addedWords)}, {t.removed(removedWords).toLocaleLowerCase("hr")}</OglNote>
      {changed && fromLabel !== undefined && toLabel !== undefined && <>
        <p className={styles.sideOpen}>
          <button ref={opener} type="button" aria-haspopup="dialog" className={oglStyles.soft} onClick={() => setSide(true)}><OglIcon name="Columns2" />{t.sideBySide}</button>
        </p>
        {side && <SideBySide comparison={comparison} fromLabel={fromLabel} toLabel={toLabel} onClose={closeSide} />}
      </>}
      {!changed && <OglEmpty>{t.noChanges}</OglEmpty>}
      {groupBlocks(blocks, onlyChanges).map((item, index) => "hidden" in item ? (
        <p key={index} className={styles.unchangedCount} data-unchanged-count={item.hidden}>{t.unchangedParagraphs(item.hidden)}</p>
      ) : item.change === "unchanged" ? (
        <p key={index} className={styles.unchangedText} style={wrap}>{item.text}</p>
      ) : <div key={index} className={styles.preview}><DiffView parts={[{ kind: item.change, text: item.text }]} /></div>)}
    </>
  );
}
