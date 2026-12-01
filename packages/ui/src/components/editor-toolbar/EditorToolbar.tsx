"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Icon, type IconName } from "../../icons/icons";
import { editorToolbarHr } from "./messages.hr";
import { toolbarIndex } from "./editor-toolbar-logic";
import styles from "./EditorToolbar.module.css";

export type EditorToolbarAction = {
  id: string;
  /** The accessible name; also the visible text above 640 px. */
  label: string;
  icon: IconName;
  visual?: ReactNode;
  popup?: "menu" | "dialog";
  expanded?: boolean;
  controls?: string;
  onSelect: () => void;
  /** A toggle: shown with aria-pressed. */
  pressed?: boolean;
  disabled?: boolean;
  /** Announced as aria-keyshortcuts, e.g. "Control+B". */
  shortcut?: string;
};

export type EditorToolbarChoice = {
  /** The chosen option, or null when none applies (e.g. inside a list item or a quote): the select then shows a disabled "—". */
  value: string | null;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
};

export type EditorToolbarGroup = {
  id: string;
  label: string;
  /** The buttons of the group; empty when the group is one `choice`. */
  actions: readonly EditorToolbarAction[];
  /** The group is one native select named by `label` (the prototype's #blockStyle) instead of buttons. */
  choice?: EditorToolbarChoice;
  /** Hidden at narrow widths (still reachable through the keyboard shortcuts and the command palette). */
  secondary?: boolean;
};

export type EditorToolbarProps = {
  groups: readonly EditorToolbarGroup[];
  label?: string;
};

/**
 * The editor toolbar (M5.2, DAN-211): one Tab stop for the whole bar, arrows,
 * Home and End move between the buttons of all groups. Below 640 px the words
 * go and only the icons stay; a secondary group is hidden.
 */
export function EditorToolbar({ groups, label = editorToolbarHr.toolbar }: EditorToolbarProps) {
  const [active, setActive] = useState(0);
  // A keyboard change of the style select keeps focus on the select: the command focuses the editor,
  // so the next arrow would move the caret instead of the choice.
  const keyed = useRef(false);
  // A choice (select) is one stop in the same row of controls, before the buttons of its group.
  const flat = groups.flatMap((g) => [...(g.choice ? [{ disabled: g.choice.disabled }] : []), ...g.actions.map((a) => ({ disabled: a.disabled }))]);
  // The one tab stop sits on an enabled control: the active one, else the next enabled, else the first.
  const enabled = flat.map((f, i) => (f.disabled ? -1 : i)).filter((i) => i >= 0);
  const tabStop = enabled.includes(active) ? active : (enabled.find((i) => i > active) ?? enabled[0] ?? 0);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Up and down belong to an open or focused select; Home and End stay the select's own too.
    if (event.target instanceof HTMLSelectElement && event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const toolbar = event.currentTarget;
    const measured = toolbar.getClientRects().length > 0;
    const buttons = [...toolbar.querySelectorAll<HTMLButtonElement | HTMLSelectElement>("button, select")]
      .filter((button) => !button.disabled && (measured ? button.getClientRects().length > 0 : !button.closest("[hidden]")));
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement | HTMLSelectElement);
    const next = toolbarIndex(current < 0 ? 0 : current, buttons.length, event.key);
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  };

  let index = -1;
  return (
    <div role="toolbar" aria-label={label} aria-orientation="horizontal" className={styles.toolbar} onKeyDown={onKeyDown}>
      {groups.map((group) => (
        <div key={group.id} role="group" aria-label={group.label} data-toolbar-group={group.id} data-secondary={group.secondary ? "" : undefined}
          className={group.secondary ? `${styles.group} ${styles.secondary}` : styles.group}>
          {group.choice && (() => {
            index += 1;
            const i = index;
            return (
            <select className={styles.select} aria-label={group.label} title={group.label} value={group.choice.value ?? ""}
              disabled={group.choice.disabled} tabIndex={i === tabStop ? 0 : -1} onFocus={() => setActive(i)} onKeyDown={() => { keyed.current = true; }} onPointerDown={() => { keyed.current = false; }}
              onChange={(e) => {
                const select = e.currentTarget, byKey = keyed.current;
                keyed.current = false;
                group.choice!.onChange(e.target.value);
                if (byKey) select.focus();
              }}>
              {group.choice.value === null && <option value="" disabled>—</option>}
              {group.choice.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            );
          })()}
          {group.actions.map((a) => {
            index += 1;
            const i = index;
            return (
              <button key={a.id} type="button" className={styles.button} aria-label={a.label} title={a.label} aria-haspopup={a.popup}
                data-toolbar-action={a.id}
                aria-expanded={a.expanded} aria-controls={a.controls} aria-pressed={a.pressed} aria-keyshortcuts={a.shortcut} disabled={a.disabled}
                tabIndex={i === tabStop ? 0 : -1} onFocus={() => setActive(i)} onClick={a.onSelect}>
                {a.visual ?? <Icon name={a.icon} />}
                <span className={styles.text} aria-hidden="true">{a.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
