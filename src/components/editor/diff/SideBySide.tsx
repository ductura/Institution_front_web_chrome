"use client";

// ED-OGL-6: a second, optional view of one comparison: the earlier version on a sheet to the left, the later one on a sheet to
// the right, over the whole screen with the editor blurred behind. The one-sheet view stays the default (ComparisonResult).
import { useEffect, useId, useRef } from "react";

import { OglIcon, oglStyles } from "../ogl-dialog/parts";
import styles from "./SubmissionComparisonDialogs.module.css";
import type { Comparison } from "./comparison-read";
import { comparisonHr as t } from "./messages.hr";

type Block = Comparison["blocks"][number];
/** One line of the two sheets: what stood before (left) and what stands after (right); either may be empty. */
type Row = { before?: Block; after?: Block };

/** Unchanged blocks stand on both sheets; a removed block followed by an added one share a row, so the sheets stay level. */
export function pairRows(blocks: readonly Block[]): Row[] {
  const rows: Row[] = [];
  for (const block of blocks) {
    const last = rows[rows.length - 1];
    if (block.change === "unchanged") rows.push({ before: block, after: block });
    else if (block.change === "removed") rows.push({ before: block });
    else if (last && last.before?.change === "removed" && !last.after) last.after = block;
    else rows.push({ after: block });
  }
  return rows;
}

function Cell({ block, side }: { block?: Block; side: "before" | "after" }) {
  if (!block) return <div className={styles.sideCell} data-side={side} aria-hidden="true" />;
  const text = block.change === "removed" ? <del><span className={styles.srOnly}>{t.removedMark}</span>{block.text}</del>
    : block.change === "added" ? <ins><span className={styles.srOnly}>{t.addedMark}</span>{block.text}</ins> : block.text;
  return <div className={styles.sideCell} data-side={side} data-kind={block.kind}><p>{text}</p></div>;
}

export function SideBySide({ comparison, fromLabel, toLabel, onClose }: {
  comparison: Comparison; fromLabel: string; toLabel: string; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open && typeof dialog.showModal === "function") dialog.showModal();
    return () => { if (dialog?.open && typeof dialog.close === "function") dialog.close(); };
  }, []);
  const rows = pairRows(comparison.blocks);
  return (
    <dialog ref={ref} className={styles.side} aria-labelledby={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className={styles.sideHead}>
        <h2 id={title}>{t.sideTitle}</h2>
        <button type="button" className={oglStyles.soft} onClick={onClose} autoFocus>
          <OglIcon name="X" size={16} />{t.backToList}
        </button>
      </header>
      <div className={styles.sideLabels} aria-hidden="true">
        <span><b>{t.before}</b> {fromLabel}</span>
        <span><b>{t.after}</b> {toLabel}</span>
      </div>
      <div className={styles.sideSheets} tabIndex={0} role="region" aria-label={t.sideTitle}>
        <h3 className={styles.srOnly}>{t.before}: {fromLabel}. {t.after}: {toLabel}.</h3>
        {rows.map((row, index) => (
          <div key={index} className={styles.sideRow}>
            <Cell block={row.before} side="before" />
            <Cell block={row.after} side="after" />
          </div>
        ))}
      </div>
    </dialog>
  );
}
