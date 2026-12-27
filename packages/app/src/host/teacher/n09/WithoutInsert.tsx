"use client";

// "Rad bez jednog umetka" (R-43): in the window of a paragraph the reader chooses an insertion, and the whole work as it stands at
// this change is drawn without it, on the editor's paper and under a line that says the picture is imagined.
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";

import type { DocumentNodeV3 } from "@/domain/document";
import { WorkPaper } from "../../shared/work-paper/WorkPaper";
import { shorten } from "./display";
import { ReplayDialog } from "./ReplayDialog";
import styles from "./SentenceTrail.module.css";
import own from "./WithoutInsert.module.css";
import type { TextLineage } from "./text-lineage";
import { insertsIn, withoutChange } from "./without";
import { withoutMessages as t } from "./without.messages.hr";

/** Nothing at all when no insertion in the paragraph is long enough to be left out. */
export function WithoutChoice({ lineage, id, onPick }: { lineage: TextLineage; id: string; onPick: (change: number) => void }) {
  const [open, setOpen] = useState(false);
  const inserts = useMemo(() => insertsIn(lineage, id), [lineage, id]);
  if (inserts.length === 0) return null;
  return (
    <div className={styles.trail} data-without="">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{t.open}</button>
      {open && inserts.map(({ change, text }) => (
        <button type="button" key={change} onClick={() => onPick(change)}>{t.item(change, shorten(text, 72))}</button>
      ))}
    </div>
  );
}

export function WithoutDialog({ change, paragraph, lineage, nodes, onClose, ...paper }: {
  change: number; paragraph: string; lineage: TextLineage; nodes: readonly DocumentNodeV3[]; onClose: () => void;
} & Pick<ComponentProps<typeof WorkPaper>, "format" | "sources" | "omitted" | "zoom">) {
  const left = useMemo(() => withoutChange(nodes, lineage, change), [nodes, lineage, change]);
  const sheet = useRef<HTMLDivElement>(null);
  // The place the insertion stood at, or what now stands there when the whole paragraph went with it.
  const at = Math.max(0, nodes.findIndex((node) => node.id === paragraph));
  const place = [...nodes.slice(0, at + 1)].reverse().find((node) => left?.some((own) => own.id === node.id))?.id;
  useEffect(() => {
    if (place !== undefined) sheet.current?.querySelector(`[data-node-id="${CSS.escape(place)}"]`)?.scrollIntoView({ block: "center" });
  }, [place]);
  if (left === null) return null;
  return (
    <ReplayDialog id="rp-without" sheet title={t.title(change)} onClose={onClose}>
      <p className={`nema ${own.imagined}`} data-imagined="">{t.imagined} {t.later}</p>
      <div ref={sheet}><WorkPaper {...paper} whole label={t.sheet(change)} work={{ nodes: left }} /></div>
    </ReplayDialog>
  );
}
