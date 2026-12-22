"use client";

// ED-PREGLED-OZNAKE: the draft view's numbers beside the commented paragraphs, each tied to the card
// with the same number. The submitted view draws its own in MarginMap. Geometry is only read.
import { useEffect, useRef, useState, type RefObject } from "react";

import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { elementsById } from "../comments/along-text";
import { pinSpots } from "./MarginMap";
import styles from "./margin.module.css";

type Spot = ReturnType<typeof pinSpots>[number] & { left: number };

export default function DraftPins({ manuscript, placed, onSelect }: {
  manuscript: RefObject<HTMLDivElement | null>; placed: readonly PlacedThread[]; onSelect: (number: number) => void;
}) {
  const layer = useRef<HTMLElement>(null);
  const [spots, setSpots] = useState<readonly Spot[]>([]);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const root = manuscript.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const origin = layer.current?.getBoundingClientRect();
        if (!origin) return;
        // Beside the paragraph, in the sheet's margin; never past the edge of the window.
        const edge = document.documentElement.clientWidth || Infinity;
        setSpots(pinSpots(elementsById(root), placed).map((spot) =>
          ({ ...spot, y: spot.y - origin.top, left: Math.min(spot.rect.right + 18, edge - 16) - origin.left })));
        // The card the panel marks as current; the panel may be closed or mounted again on a phone.
        const card = document.querySelector<HTMLElement>('[data-tool="comments"] [data-thread-number][data-active="true"]');
        setActive(card ? Number(card.dataset.threadNumber) : null);
      });
    };
    const resize = new ResizeObserver(update);
    resize.observe(root);
    const text = new MutationObserver(update);
    text.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
    const cards = new MutationObserver(update);
    cards.observe(document.body, { subtree: true, childList: true, attributeFilter: ["data-active"] });
    window.addEventListener("resize", update);
    update();
    return () => {
      resize.disconnect();
      text.disconnect();
      cards.disconnect();
      window.removeEventListener("resize", update);
      cancelAnimationFrame(frame);
    };
  }, [manuscript, placed]);

  return <nav ref={layer} className={styles.beside} aria-label="Brojevi komentara">
    {spots.map((spot) => {
      const label = `Otvori komentar ${spot.number}`;
      return <button type="button" className={styles.pin} key={spot.number} style={{ top: spot.y, left: spot.left }}
        data-kind={spot.kind} data-active={spot.number === active} aria-current={spot.number === active || undefined}
        aria-label={label} title={spot.quote ? `${label}, ${spot.quote}` : label} onClick={() => onSelect(spot.number)}>
        <span>{spot.number}</span>
      </button>;
    })}
  </nav>;
}
