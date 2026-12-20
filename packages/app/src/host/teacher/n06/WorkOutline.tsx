"use client";

// PRIKAZ-RADA-GRAF: "Struktura rada", the headings of the text as a tree; a heading takes the reader to its place.
import type { OutlineEntry } from "./outline-model";
import { workFrameMessages as text } from "./messages.hr";
import styles from "./outline.module.css";

export function goToHeading(root: Document | HTMLElement, id: string | null): void {
  const target = id === null && root instanceof HTMLElement ? root : root.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id ?? "")}"]`);
  if (target === null) return;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
}

export default function WorkOutline({ entries }: { entries: readonly OutlineEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <nav className={styles.outline} aria-label={text.outline}>
      <h2 className={styles.title}>{text.outline}</h2>
      <ol>
        {entries.map((e) => (
          <li key={e.id} data-level={e.level}>
            <button type="button" onClick={() => goToHeading(document, e.id)}>{e.text}</button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
