import { Glyph, type GlyphName } from "./glyph";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

export type PocketPanel = "contents" | "comments" | "notes" | "submission";

const ITEMS: readonly { key: PocketPanel; icon: GlyphName; label: string }[] = [
  { key: "contents", icon: "ListTree", label: t.pocket.contents },
  { key: "comments", icon: "MessagesSquare", label: t.pocket.comments },
  { key: "notes", icon: "NotebookPen", label: t.pocket.notes },
  { key: "submission", icon: "FileCheck2", label: t.pocket.submission },
];

export type PocketBarProps = {
  /** The panel that is open now, if any. */
  readonly active?: PocketPanel | null;
  readonly onOpen: (panel: PocketPanel) => void;
};

/** The bottom bar of the phone (up to 980 px): the four side panels as one row of buttons. */
export function PocketBar({ active = null, onOpen }: PocketBarProps) {
  return (
    <nav className={`${css.tok} ${css.pocket}`} aria-label={t.pocket.label} data-print-hide>
      {ITEMS.map((item) => (
        <button key={item.key} type="button" className={css.navItem} aria-pressed={active === item.key} onClick={() => onOpen(item.key)}>
          <Glyph name={item.icon} size={20} />
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
