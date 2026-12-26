import type { TileLine } from "./page-tiles";
import styles from "./PageTiles.module.css";

export type Tile = { readonly value: string; readonly label: string; readonly number: string; readonly lines: readonly TileLine[] };

/** In a long work the sheet being read is in view when the window opens. */
const show = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: "nearest" });

/** IDE-V10: the sheets as small pages; one press goes to the sheet. The words on them are a picture, not read aloud. */
export function PageTiles({ label, tiles, current, onPick }: {
  label: string; tiles: readonly Tile[]; current: string; onPick: (value: string) => void;
}) {
  return <div role="group" aria-label={label} className={styles.grid}>
    {tiles.map((tile) => <button key={tile.value} type="button" className={styles.tile} aria-label={tile.label}
      aria-current={tile.value === current ? "page" : undefined} ref={tile.value === current ? show : undefined} onClick={() => onPick(tile.value)}>
      <span className={styles.paper} aria-hidden="true">
        {tile.lines.map((line, i) => <span key={i} data-heading={line.heading ? "" : undefined}>{line.text}</span>)}
      </span>
      <span className={styles.number} aria-hidden="true">{tile.number}</span>
    </button>)}
  </div>;
}
