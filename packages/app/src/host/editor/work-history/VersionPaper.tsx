"use client";

// The two white parts of an opened version, on the editor's own paper: what restoring it changes, and its text.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Checkbox } from "@ductura/ui";

import { unchangedParagraphs, comparisonHr } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { nodeText } from "@/components/replay/replay-view";
import type { WorkBlocks } from "../../shared/work-paper/saved-work";
import { OglIconButton } from "@/components/editor/ogl-modal/OglModal";
import { WorkPaper } from "../../shared/work-paper/WorkPaper";
import { paragraphs } from "../../student/document-history/restore/restore-diff";
import { workHistoryHr as t } from "./messages.hr";
import type { VersionChange } from "./version-change";
import styles from "./WorkHistory.module.css";
import { oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";

const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** The places of change on the sheet, in order: marks with nothing but space between them are one, and so is a whole block with all that is in it. */
function changesOn(stage: HTMLElement): Element[][] {
  const out: Element[][] = [];
  for (const mark of stage.querySelectorAll("[data-diff], [data-diff-block]")) {
    const last = out.at(-1)?.at(-1);
    if (last?.contains(mark)) continue;
    const between = document.createRange();
    if (last !== undefined && last.closest("[data-node-id]") === mark.closest("[data-node-id]")) {
      between.setStartAfter(last);
      between.setEndBefore(mark);
      const kept = between.cloneContents();
      // The end of a page inside a change does not make two of it.
      for (const gap of kept.querySelectorAll(".ductura-page-gap")) gap.remove();
      if (kept.textContent!.trim() === "") { out.at(-1)!.push(mark); continue; }
    }
    out.push([mark]);
  }
  return out;
}

/** The changes of the sheet one by one. The first stays in view until the reader moves: the page breaks and the fonts that arrive later push the text down. */
function useChanges(stage: RefObject<HTMLElement | null>, drawn: unknown, onlyChanged: boolean) {
  const [place, setPlace] = useState({ at: 0, of: 0 });
  const show = useCallback((at: number) => {
    if (stage.current === null) return;
    const changes = changesOn(stage.current);
    const now = changes[at] ?? [];
    for (const { classList } of changes.flat()) classList.remove(styles.here!);
    for (const { classList } of now) classList.add(styles.here!);
    // What is taller than the window is shown from its start.
    const tall = (now[0]?.getBoundingClientRect().height ?? 0) > window.innerHeight / 2;
    now[0]?.scrollIntoView?.({ block: tall ? "start" : "center" });
    setPlace((was) => (was.at === at && was.of === changes.length ? was : { at, of: changes.length }));
  }, [stage]);
  useEffect(() => {
    const el = stage.current;
    const first = () => show(0);
    first();
    if (el === null || typeof ResizeObserver === "undefined") return undefined;
    const resize = new ResizeObserver(first);
    resize.observe(el);
    const release = () => resize.disconnect();
    for (const hand of HANDS) document.addEventListener(hand, release, { capture: true, passive: true, once: true });
    return () => {
      release();
      for (const hand of HANDS) document.removeEventListener(hand, release, { capture: true });
    };
  }, [stage, show, drawn, onlyChanged]);
  return { ...place, step: useCallback((by: 1 | -1) => show((place.at + by + place.of) % place.of), [show, place]) };
}

/** The arrow keys go from change to change wherever the focus is in the window, or nowhere, as after the version was opened; a field keeps its own. */
function useArrowKeys(stage: RefObject<HTMLElement | null>, step: (by: 1 | -1) => void, on: boolean): void {
  useEffect(() => {
    const dialog = stage.current?.closest("dialog");
    if (!on || !dialog) return undefined;
    const press = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as Element;
      if (target !== document.body && !dialog.contains(target)) return;
      if (target.matches("input:not([type=checkbox]), textarea, select, [contenteditable]")) return;
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [stage, step, on]);
}

/** `tools`: the ways out of this view; they stand in one row with what the change comes to. */
export function ChangePaper({ change, name, label, revision, format, tools }: { change: VersionChange; name: string; label?: string; revision: number; format: PageFormat | undefined; tools: ReactNode }) {
  const [onlyChanged, setOnlyChanged] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const { at, of, step } = useChanges(stage, change, onlyChanged);
  useArrowKeys(stage, step, of > 1);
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
        <div className={styles.row}>
          {unchanged.size > 0
            ? <Checkbox label={comparisonHr.onlyChanges} checked={onlyChanged} onChange={(e) => setOnlyChanged(e.currentTarget.checked)} /> : null}
          {of > 1 ? (
            <div className={styles.steps}>
              <OglIconButton icon="ArrowLeft" label={t.previousChange} aria-keyshortcuts="ArrowLeft" onClick={() => step(-1)} />
              <span aria-live="polite">{t.changePlace(at + 1, of)}</span>
              <OglIconButton icon="ArrowRight" label={t.nextChange} aria-keyshortcuts="ArrowRight" onClick={() => step(1)} />
            </div>
          ) : null}
        </div>
      </div>
      {onlyChanged ? <p role="status" className={styles.left}>{unchangedParagraphs(unchanged.size)}</p> : null}
      <div className={styles.stage} ref={stage}>
        <WorkPaper label={label ?? t.compareCurrentTitle(name)} work={work} sources={sources} omitted={onlyChanged ? unchanged : undefined} {...(format === undefined ? {} : { format })} />
      </div>
    </div>
  );
}

/** `flat`: one run of text on the window itself, with no page drawn around it. */
export function TextPaper({ work, name, revision, format, flat = false }: { work: WorkBlocks; name: string; revision: number; format: PageFormat | undefined; flat?: boolean }) {
  return (
    <div data-version-text={revision}>
      {work.nodes.length === 0 || (work.nodes.length === 1 && nodeText(work.nodes[0]!) === "" && work.nodes[0]!.children.length === 0)
        ? <p className={o.empty}>{t.blank}</p>
        : <div className={flat ? styles.flat : styles.stage}><WorkPaper whole={flat} label={t.readOnly(name)} work={work} sources={work.sources} {...(format === undefined ? {} : { format })} /></div>}
    </div>
  );
}
