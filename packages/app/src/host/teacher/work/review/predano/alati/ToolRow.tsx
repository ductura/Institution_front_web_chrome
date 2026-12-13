import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Glyph } from "./glyph";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * "Čitaj bez bočnih ploča": the state of the focus mode. F toggles it and Esc leaves it, unless the teacher is
 * typing, a key modifier is held or a dialog is open. The shell puts `data-reading-focus` on its root while it is
 * on and hides the side panels, the mast and the bottom bar.
 */
export function useFocusMode(): { focus: boolean; toggle: () => void; leave: () => void } {
  const [focus, setFocus] = useState(false);
  const toggle = useCallback(() => setFocus((on) => !on), []);
  const leave = useCallback(() => setFocus(false), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      if (document.querySelector("dialog[open]") !== null) return;
      if (event.key.toLowerCase() === "f") setFocus((on) => !on);
      else if (event.key === "Escape") setFocus(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return { focus, toggle, leave };
}

export type ReaderToolRowProps = {
  /** The bookmark of the margin (part P1); drawn first in the reading view. */
  readonly bookmarkSlot?: ReactNode;
  /** True in the reading view (whole work); in the other views only the settings button stays. */
  readonly reading: boolean;
  readonly focus: boolean;
  readonly onSearch: () => void;
  readonly onSettings: () => void;
  readonly onToggleFocus: () => void;
};

/**
 * The right-hand tool row of the bar: bookmark, "Pronađi u radu", "Postavke čitanja" (the "Aa" button in the
 * reading view, the sun and moon elsewhere), and the focus toggle.
 */
export function ReaderToolRow({ bookmarkSlot, reading, focus, onSearch, onSettings, onToggleFocus }: ReaderToolRowProps) {
  return (
    <div className={`${css.tok} ${css.tools}`} data-print-hide>
      {reading ? bookmarkSlot : null}
      {reading ? (
        <button type="button" className={css.iconBtn} aria-label={t.search.open} title={t.search.open} onClick={onSearch}>
          <Glyph name="Search" />
        </button>
      ) : null}
      <button type="button" className={css.iconBtn} aria-label={t.settings.open} title={t.settings.open} onClick={onSettings}>
        {reading ? <span aria-hidden="true" style={{ font: "600 0.95rem var(--ui, inherit)" }}>Aa</span> : <Glyph name="SunMoon" />}
      </button>
      <button
        type="button"
        className={css.iconBtn}
        aria-pressed={focus}
        aria-label={focus ? t.focus.leave : t.focus.enter}
        title={focus ? t.focus.leave : t.focus.enter}
        onClick={onToggleFocus}
      >
        <Glyph name={focus ? "Minimize" : "Maximize"} />
      </button>
    </div>
  );
}

export type MastActionsProps = {
  readonly onDownloads: () => void;
  readonly onMore: () => void;
};

/** The top-right buttons of the mast: "Preuzmi ili ispiši", and on a phone "Više mogućnosti". */
export function MastActions({ onDownloads, onMore }: MastActionsProps) {
  return (
    <div className={`${css.tok} ${css.mastActions}`} data-print-hide>
      <button type="button" className={`${css.iconBtn} ${css.hideOnPhone}`} aria-label={t.downloads.open} title={t.downloads.open} onClick={onDownloads}>
        <Glyph name="Download" />
      </button>
      <button type="button" className={`${css.iconBtn} ${css.phone}`} aria-label={t.more.phone} title={t.more.phone} onClick={onMore}>
        <Glyph name="Menu" />
      </button>
    </div>
  );
}

/** The ellipsis button "Ostali alati" at the foot of the side panel. */
export function MoreToolsButton({ onClick }: { onClick: () => void }) {
  return (
    <span className={css.tok}>
      <button type="button" className={css.iconBtn} aria-label={t.more.open} title={t.more.open} onClick={onClick}>
        <Glyph name="Ellipsis" />
      </button>
    </span>
  );
}
