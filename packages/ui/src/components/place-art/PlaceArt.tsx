import { RailArt } from "../side-shell/rail-art";
import type { RailIconName } from "../side-shell/rail-icons";
import styles from "./PlaceArt.module.css";

/**
 * A place's two-tone art (rail-art.tsx) at illustration size in the main part of the app (IKONE.md, Daniel
 * 6. 12.). It only decorates: the text next to it names the place, so it stays hidden from readers.
 * The size is a class of the caller (CSP: no inline style), 40 px by default.
 */
export function PlaceArt({ name, className }: { name: RailIconName; className?: string | undefined }) {
  return (
    <span className={className === undefined ? styles.art : `${styles.art} ${className}`} aria-hidden="true">
      <RailArt name={name} />
    </span>
  );
}
