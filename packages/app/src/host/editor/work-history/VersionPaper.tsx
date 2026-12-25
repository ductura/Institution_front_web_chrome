"use client";

// The two white parts of an opened version, on the editor's own paper: what restoring it changes, and its text.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Checkbox } from "@ductura/ui";

import { unchangedParagraphs, comparisonHr } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { nodeText } from "@/components/replay/replay-view";
import type { WorkBlocks } from "../../shared/work-paper/saved-work";
import { WorkPaper } from "../../shared/work-paper/WorkPaper";
import { paragraphs } from "../../student/document-history/restore/restore-diff";
import { workHistoryHr as t } from "./messages.hr";
import type { VersionChange } from "./version-change";
import styles from "./WorkHistory.module.css";
import { oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";

const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** Keeps the first change in view until the reader moves: the page breaks and the fonts that arrive later push the text down. */
function useFirstChange(stage: RefObject<HTMLElement | null>, drawn: unknown): void {
  useEffect(() => {
    const el = stage.current;
    const show = () => el?.querySelector("[data-diff], [data-diff-block]")?.scrollIntoView?.({ block: "center" });
    show();
    if (el === null || typeof ResizeObserver === "undefined") return undefined;
    const resize = new ResizeObserver(show);
    resize.observe(el);
    const release = () => resize.disconnect();
    for (const hand of HANDS) document.addEventListener(hand, release, { capture: true, passive: true, once: true });
    return () => {
      release();
      for (const hand of HANDS) document.removeEventListener(hand, release, { capture: true });
    };
  }, [stage, drawn]);
}

/** `tools`: the ways out of this view; they stand in one row with what the change comes to. */
export function ChangePaper({ change, name, revision, format, tools }: { change: VersionChange; name: string; revision: number; format: PageFormat | undefined; tools: ReactNode }) {
  const [onlyChanged, setOnlyChanged] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  useFirstChange(stage, change);
  const many = change.other ? t.parts : paragraphs;
  const { work, sources, added, removed, changed, unchanged, onlyShape } = change;
  if (added + removed + changed === 0) {
    return (
      <div data-current-comparison={revision}>
        {tools}
        <p role="status" className={o.empty}>{onlyShape ? t.compareCurrentOnlyShape : t.compareCurrentNoChanges}</p>
      </div>
    );
  }
  return (
    <div data-current-comparison={revision}>
      <div className={styles.head}>
        {tools}
        <p data-diff-legend="">
          {added > 0 ? <span data-diff-kind="added"><span>{t.added}</span> {many(added)}</span> : null}
          {removed > 0 ? <span data-diff-kind="removed"><span>{t.removed}</span> {many(removed)}</span> : null}
          {changed > 0 ? <span data-diff-kind="changed"><span>{t.changed}</span> {t.parts(changed)}</span> : null}
        </p>
        {unchanged.size > 0
          ? <Checkbox label={comparisonHr.onlyChanges} checked={onlyChanged} onChange={(e) => setOnlyChanged(e.currentTarget.checked)} /> : null}
      </div>
      {onlyChanged ? <p role="status" className={styles.left}>{unchangedParagraphs(unchanged.size)}</p> : null}
      <div className={styles.stage} ref={stage}>
        <WorkPaper label={t.compareCurrentTitle(name)} work={work} sources={sources} omitted={onlyChanged ? unchanged : undefined} {...(format === undefined ? {} : { format })} />
      </div>
    </div>
  );
}

export function TextPaper({ work, name, revision, format }: { work: WorkBlocks; name: string; revision: number; format: PageFormat | undefined }) {
  return (
    <div data-version-text={revision}>
      {work.nodes.length === 0 || (work.nodes.length === 1 && nodeText(work.nodes[0]!) === "" && work.nodes[0]!.children.length === 0)
        ? <p className={o.empty}>{t.blank}</p>
        : <div className={styles.stage}><WorkPaper label={t.readOnly(name)} work={work} sources={work.sources} {...(format === undefined ? {} : { format })} /></div>}
    </div>
  );
}
