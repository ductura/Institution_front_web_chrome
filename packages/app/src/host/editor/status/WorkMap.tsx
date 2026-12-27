import { useRef, useState, type KeyboardEvent } from "react";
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
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const index = hover ?? active;
  const section = map.chapters.find(({ blocks }) => index <= blocks.at(-1)!.index);
  const block = section?.blocks.find((b) => b.index === index);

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
    setHover(null);
    list.current?.querySelector<HTMLButtonElement>(`[data-block="${next}"]`)?.focus();
  }

  return <Dialog open sheet wide title={t.title} initialFocus={first} onClose={onClose}
    actions={<Button tone="quiet" onClick={onBack}>{t.back}</Button>}>
    {map.count === 0 ? <p>{t.empty}</p> : <>
      <p className={styles.hint}>{t.hint}</p>
      <div className={styles.map}>
        <div ref={list} className={styles.list}>
          {map.chapters.map(({ title, blocks }) => <div key={blocks[0]!.pos} role="group" aria-label={title} className={styles.chapter}>
            <div className={styles.heading}>{title} <span>{t.summary(blocks.length)}</span></div>
            <div className={styles.cells}>
              {blocks.map((b, i) => <button key={b.pos} type="button" ref={b.index === 0 ? first : undefined}
                className={styles.cell} data-block={b.index} data-preview={b.index === index ? "" : undefined}
                aria-label={`${t.label(i + 1, b.words)}, ${b.preview || t.blank}`}
                tabIndex={active === b.index ? 0 : -1}
                onFocus={() => { setActive(b.index); setHover(null); }}
                onMouseEnter={() => setHover(b.index)} onMouseLeave={() => setHover(null)}
                onKeyDown={(event) => navigate(event, b.index)} onClick={() => onPick(b.pos)}>
                <span style={{ width: map.longest ? `${100 * b.words / map.longest}%` : "0%" }} />
              </button>)}
            </div>
          </div>)}
        </div>
        {section && block && <div className={styles.preview} aria-hidden="true">
          <strong>{section.title}</strong>
          <div>{t.label(index - section.blocks[0]!.index + 1, block.words)}</div>
          <p>{block.preview || t.blank}</p>
        </div>}
      </div>
    </>}
  </Dialog>;
}
