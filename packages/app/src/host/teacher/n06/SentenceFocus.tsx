import { useEffect, useMemo, useState } from "react";
import { Icon } from "./StudioIcons";
import s from "./studio-dialog.module.css";

export type Sentence = { block: HTMLElement; text: string; start: number; end: number };

function sentences(text: string) {
  if (typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("hr", { granularity: "sentence" }).segment(text), ({ segment }) => segment);
  }
  return text.match(/[^.!?]+[.!?]*\s*|[.!?]+\s*/gu) ?? [text];
}

// Count UTF-16 offsets across formatting spans without changing the manuscript or
// the browser selection, which belongs to the native comment form.
function point(block: HTMLElement, offset: number): [Node, number] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (offset <= length) return [node, offset];
    offset -= length;
  }
  return [block, block.childNodes.length];
}

export default function SentenceFocus({ sentence, clear }: { sentence: Sentence; clear: (value: null) => void }) {
  const { block, text, start, end } = sentence;
  const lines = useMemo(() => sentences(text), [text]);
  const [offset, setOffset] = useState(start);
  let position = 0;
  const index = lines.findIndex((part) => {
    if (offset === position) return true;
    position += part.length;
    return false;
  });
  const line = lines[index] ?? "";
  useEffect(() => {
    if (!block.isConnected || block.textContent !== text || !line || (offset === start && start + line.length !== end)) {
      clear(null);
      return;
    }
    const range = document.createRange();
    range.setStart(...point(block, offset));
    range.setEnd(...point(block, offset + line.length));
    block.classList.add(s.focused!);
    if (typeof Highlight === "function") CSS.highlights.set("studio-sentence", new Highlight(range));
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") clear(null); };
    document.addEventListener("keydown", key);
    const observer = new MutationObserver(() => {
      if (!block.isConnected || block.textContent !== text) clear(null);
    });
    observer.observe(block.parentElement ?? block, { childList: true, subtree: true, characterData: true });
    const frame = requestAnimationFrame(() => {
      const area = block.closest<HTMLElement>("[role=region]");
      if (!area) return;
      const rect = range.getBoundingClientRect(), view = area.getBoundingClientRect();
      if (rect.top < view.top + 20 || rect.bottom > view.bottom - 80) {
        area.scrollTop += rect.top - view.top - Math.max(58, view.height * .32);
      }
    });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      block.classList.remove(s.focused!);
      CSS.highlights?.delete("studio-sentence");
      document.removeEventListener("keydown", key);
    };
  }, [block, text, offset, line, clear, start, end]);
  return <div className={s.sentence} role="group" aria-label="Fokus na rečenicu">
    <span><Icon name="focus" size={16} />Rečenica</span>
    <button aria-label="Prethodna rečenica" disabled={index <= 0}
      onClick={() => setOffset(offset - lines[index - 1]!.length)}><Icon name="right" /></button>
    <span aria-live="polite">{index + 1} / {lines.length}</span>
    <button aria-label="Sljedeća rečenica" disabled={index + 1 >= lines.length}
      onClick={() => setOffset(offset + line.length)}><Icon name="right" /></button>
    <button aria-label="Isključi fokus na rečenicu" onClick={() => clear(null)}><Icon name="close" /></button>
  </div>;
}
