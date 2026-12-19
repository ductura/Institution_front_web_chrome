import { useEffect, useState, type RefObject } from "react";
import type { DocumentNodeV3 } from "@/domain/document";
import type { Histories } from "./video";
import { selectedSteps } from "./portions";
import display from "./Display.module.css";

export function SelectionReplay({ stage, nodes, histories, at, pause, play }: {
  stage: RefObject<HTMLDivElement | null>; nodes: readonly DocumentNodeV3[]; histories: Histories; at: number;
  pause: (playing: false) => void; play: (indices: number[], partial: boolean) => void;
}) {
  const [active, setActive] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const update = () => {
      const selection = window.getSelection();
      const sheet = stage.current?.querySelector('[role="document"]');
      const valid = !!selection && !selection.isCollapsed && selection.rangeCount === 1 &&
        !!sheet?.contains(selection.getRangeAt(0).commonAncestorContainer) && !!selection.toString().trim();
      if (valid) pause(false);
      setActive(valid);
      setMissing(false);
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, [stage, pause]);
  if (!active) return null;
  if (missing) return <span className={display.follow} role="status">Nema zabilježenih izmjena odabira</span>;
  return <button type="button" className={display.follow} style={{ width: "max-content", maxWidth: "95%" }}
    onMouseDown={event => event.preventDefault()} onClick={() => {
      const selection = window.getSelection();
      const sheet = stage.current?.querySelector<HTMLElement>('[role="document"]');
      if (!selection?.rangeCount || !sheet || !sheet.contains(selection.getRangeAt(0).commonAncestorContainer)) return;
      const { indices, partial } = selectedSteps(sheet, selection.getRangeAt(0), nodes, histories, at);
      if (!indices.length) { setMissing(true); return; }
      selection.removeAllRanges();
      play(indices, partial);
    }}>Reproduciraj odabir</button>;
}
