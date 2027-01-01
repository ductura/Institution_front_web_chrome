"use client";

import { useEffect, useRef } from "react";
import type { LiveTextDocument } from "@/components/teacher/comment-place";
import { carryParagraphStyle } from "../../../../editor-core/src/editor/paragraph-styles";
import type { EffectiveStyle } from "../editor/bibliography/student/styled-entries";
import { ReadOnlySheetText } from "../editor/readonly/ReadOnlySheetText";
import { writeLabel } from "./cite-label";
import type { BlockLook } from "./work-text";

type EngineFill = (holder: HTMLElement, id: string) => void;

/** Copies one block of our engine's drawing into the reader; what is not the author's text (a citation, a footnote mark) is `data-atom`. */
export function fillFrom(engine: HTMLElement | null, holder: HTMLElement, id: string, look: BlockLook | undefined, text: string) {
  const drawn = engine?.querySelector<HTMLElement>(`[data-node-id=${JSON.stringify(id)}]`);
  if (look?.marker) { holder.dataset.marker = look.marker; holder.style.setProperty("--razina", String(look.level ?? 0)); }
  if (look?.quote) holder.dataset.quote = "";
  if (!drawn) { holder.textContent = text; return; }
  const copy = drawn.cloneNode(true) as HTMLElement;
  for (const part of [copy, ...copy.querySelectorAll<HTMLElement>("*")]) {
    part.removeAttribute("id"); part.removeAttribute("data-node-id"); part.removeAttribute("tabindex");
    if (part.getAttribute("contenteditable") === "false") part.dataset.atom = "";
    part.removeAttribute("contenteditable");
    writeLabel(part);
  }
  if (look?.whole) return holder.replaceChildren(copy);
  carryParagraphStyle(copy, holder);
  holder.replaceChildren(...copy.childNodes);
}

/** Our engine's own read-only drawing of the work, off the screen. `onDrawn` runs again when a picture or a label arrives. */
export default function EngineText({ document, citationStyle, host, onDrawn }: { document: LiveTextDocument; citationStyle: EffectiveStyle; host: { current: HTMLDivElement | null }; onDrawn: () => void }) {
  const latest = useRef(onDrawn);
  latest.current = onDrawn;
  useEffect(() => {
    let frame = 0;
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => latest.current()); };
    const watch = new MutationObserver(later);
    watch.observe(host.current!, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["src", "data-cite-label"] });
    later();
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [host]);
  return <div ref={host} hidden inert aria-hidden="true"><ReadOnlySheetText document={document} marks={[]} insideReader citationStyle={citationStyle} /></div>;
}
