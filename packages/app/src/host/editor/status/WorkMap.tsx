import { memo, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Button, Dialog } from "@ductura/ui";
import type { WorkMapSnapshot } from "./work-map";
import { workMapHr as t } from "./work-map.hr";
import styles from "./WorkMap.module.css";

export function WorkMap({ map, onPick, onBack, onClose }: {
  map: WorkMapSnapshot;
  onPick: (pos: number) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const items = useMemo(() => map.chapters.flatMap(({ title, blocks }) =>
    blocks.map((block, i) => ({ title, block, number: i + 1 }))), [map]);
  const preview = items[index];

  return <Dialog open sheet wide title={t.title} initialFocus={first} onClose={onClose}
    actions={<Button tone="quiet" onClick={onBack}>{t.back}</Button>}>
    {map.count === 0 ? <p>{t.empty}</p> : <>
      <p className={styles.hint}>{t.hint}</p>
      <div className={styles.map}>
        <BlockList map={map} first={first} onPick={onPick} onPreview={setIndex} />
        {preview && <div className={styles.preview} aria-hidden="true">
          <strong>{preview.title}</strong>
          <div>{t.label(preview.number, preview.block.words)}</div>
          <p>{preview.block.preview || t.blank}</p>
        </div>}
      </div>
    </>}
  </Dialog>;
}

// Hover changes the preview, not the Tab stop. Keep the buttons mounted and
// touch only the old and new targets, even in a chapter with thousands of blocks.
const BlockList = memo(function BlockList({ map, first, onPick, onPreview }: {
  map: WorkMapSnapshot;
  first: RefObject<HTMLButtonElement | null>;
  onPick: (pos: number) => void;
  onPreview: (index: number) => void;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const active = useRef(0);
  const shown = useRef(0);

  function show(index: number) {
    if (index === shown.current) return;
    buttons.current[shown.current]?.removeAttribute("data-preview");
    buttons.current[index]?.setAttribute("data-preview", "");
    shown.current = index;
    onPreview(index);
  }

  function focus(index: number) {
    const previous = buttons.current[active.current];
    const next = buttons.current[index];
    if (previous) previous.tabIndex = -1;
    if (next) next.tabIndex = 0;
    active.current = index;
    show(index);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, at: number) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = map.count - 1; break;
      case "ArrowUp": case "ArrowLeft": next = Math.max(0, at - 1); break;
      case "ArrowDown": case "ArrowRight": next = Math.min(map.count - 1, at + 1); break;
      default: return;
    }
    event.preventDefault();
    show(next);
    buttons.current[next]?.focus();
  }

  return <div className={styles.list}>
    {map.chapters.map(({ title, blocks }) => <div key={blocks[0]!.pos} role="group" aria-label={title} className={styles.chapter}>
      <div className={styles.heading}>{title} <span>{t.summary(blocks.length)}</span></div>
      <div className={styles.cells}>
        {blocks.map((b, i) => <button key={b.pos} type="button" ref={(node) => {
            buttons.current[b.index] = node;
            if (b.index === 0) first.current = node;
          }}
          className={styles.cell} data-block={b.index} data-preview={b.index === 0 ? "" : undefined}
          aria-label={`${t.label(i + 1, b.words)}, ${b.preview || t.blank}`}
          tabIndex={b.index === 0 ? 0 : -1}
          onFocus={() => focus(b.index)}
          onMouseEnter={() => show(b.index)} onMouseLeave={() => show(active.current)}
          onKeyDown={(event) => navigate(event, b.index)} onClick={() => onPick(b.pos)}>
          <span style={{ width: map.longest ? `${100 * b.words / map.longest}%` : "0%" }} />
        </button>)}
      </div>
    </div>)}
  </div>;
});
