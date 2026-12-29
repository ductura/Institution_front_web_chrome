import { useEffect, useRef } from "react";
import { drawTile, type TileLine } from "./page-tiles";
import styles from "./PageTiles.module.css";

export type Tile = { readonly start: Element; readonly value: string; readonly label: string; readonly number: string; readonly lines: readonly TileLine[] };

/** In a long work the sheet being read is in view when the window opens. */
const show = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: "nearest" });

/** IDE-V10: the sheets as small pages; one press goes to the sheet. The words on them are a picture, not read aloud. */
export function PageTiles({ label, tiles, current, onPick }: {
  label: string; tiles: readonly Tile[]; current: string; onPick: (value: string) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = grid.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    // Keep pixels only for visible tiles. Long works still have the short text
    // fallback while scrolling and for pages outside the editor's render window.
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const canvas = target as HTMLCanvasElement;
        const tile = tiles[Number(canvas.dataset.pageTile)];
        if (isIntersecting && tile && drawTile(canvas, tile.start)) {
          canvas.dataset.drawn = "";
        } else {
          delete canvas.dataset.drawn;
          if (canvas.width) canvas.width = 0;
        }
      }
    }, { root });
    root.querySelectorAll("canvas[data-page-tile]").forEach((canvas) => watch.observe(canvas));
    return () => watch.disconnect();
  }, [tiles]);
  return <div ref={grid} role="group" aria-label={label} className={styles.grid}>
    {tiles.map((tile, index) => <button key={tile.value} type="button" className={styles.tile} aria-label={tile.label}
      aria-current={tile.value === current ? "page" : undefined} ref={tile.value === current ? show : undefined} onClick={() => onPick(tile.value)}>
      <span className={styles.paper} aria-hidden="true">
        <canvas width={0} height={297} data-page-tile={index} />
        {tile.lines.map((line, i) => <span key={i} data-heading={line.heading ? "" : undefined}>{line.text}</span>)}
      </span>
      <span className={styles.number} aria-hidden="true">{tile.number}</span>
    </button>)}
  </div>;
}
