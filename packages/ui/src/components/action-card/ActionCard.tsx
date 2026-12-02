"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import buttonStyles from "../Button.module.css";
import { Button } from "../Button";
import { Card } from "../Card";
import { ContextMenu } from "../context-menu/ContextMenu";
import type { MenuEntry } from "../context-menu/menu-logic";
import styles from "./ActionCard.module.css";

export type ActionCardPrimary = {
  label: string;
  /** A button when `onClick` is given, a link when `href` is. */
  onClick?: () => void;
  href?: string;
};

export type ActionCardMore = {
  label: string;
  onSelect: () => void;
  /** A destructive action: error colour, placed last behind a divider. */
  danger?: boolean;
};

export type ActionCardProps = {
  title: string;
  children?: ReactNode;
  /** The one primary action of the card (DIZAJN-PRAVILA 1/8). */
  primary: ActionCardPrimary;
  /** The secondary actions, behind the "Više" menu. Empty or missing: no menu button. */
  more?: readonly ActionCardMore[];
  /** The menu button's visible text. */
  moreLabel?: string;
  /** The menu's accessible name; defaults to the button's text. */
  menuLabel?: string;
  /** The title's heading level, as in `Card`. */
  level?: 2 | 3;
};

/** Plain actions first, destructive ones last behind a separator (3/10). `index` points back into `more`. */
export function moreEntries(more: readonly ActionCardMore[]): { entries: MenuEntry[]; order: number[] } {
  const plain = more.flatMap((item, index) => (item.danger ? [] : [index]));
  const danger = more.flatMap((item, index) => (item.danger ? [index] : []));
  const order = [...plain, ...danger];
  const item = (index: number): MenuEntry => ({ kind: "item", id: String(index), label: more[index]!.label, danger: more[index]!.danger });
  const entries: MenuEntry[] = [
    ...plain.map(item),
    ...(plain.length > 0 && danger.length > 0 ? [{ kind: "separator" } as const] : []),
    ...danger.map(item),
  ];
  return { entries, order };
}

/** A click right after the menu closed by an outside press is the same press on the button: it closes, it must not reopen. */
const REOPEN_GUARD_MS = 250;

/**
 * A card with one primary action and the rest behind "Više" (9A). Composed from `Card` (glass shell)
 * and the existing `ContextMenu` (arrow keys, Escape, focus back); the menu opens under the button.
 */
export function ActionCard({ title, children, primary, more = [], moreLabel = "Više", menuLabel, level }: ActionCardProps) {
  const button = useRef<HTMLButtonElement>(null);
  const closedAt = useRef(0);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const { entries } = moreEntries(more);

  const openMenu = () => {
    const box = button.current?.getBoundingClientRect();
    if (box) setAnchor({ x: box.left, y: box.bottom + 4 });
  };
  const close = () => {
    closedAt.current = Date.now();
    setAnchor(null);
    // The context menu hands the focus back to what had it; a button that did not take focus on click (Safari) is named here.
    button.current?.focus();
  };
  const toggle = () => {
    if (anchor !== null) return close();
    if (Date.now() - closedAt.current < REOPEN_GUARD_MS) return;
    openMenu();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" && anchor === null) {
      event.preventDefault();
      openMenu();
    }
  };

  return (
    <Card title={title} level={level}>
      {children}
      <div className={styles.actions}>
        {primary.href !== undefined ? (
          <a className={buttonStyles.button} data-tone="primary" href={primary.href} onClick={primary.onClick}>{primary.label}</a>
        ) : (
          <Button tone="primary" onClick={primary.onClick}>{primary.label}</Button>
        )}
        {more.length > 0 ? (
          <>
            <Button
              ref={button}
              tone="secondary"
              aria-haspopup="menu"
              aria-expanded={anchor !== null}
              onClick={toggle}
              onKeyDown={onKeyDown}
            >
              {moreLabel}
            </Button>
            <ContextMenu
              anchor={anchor}
              entries={entries}
              label={menuLabel ?? moreLabel}
              onSelect={(id) => more[Number(id)]?.onSelect()}
              onClose={close}
            />
          </>
        ) : null}
      </div>
    </Card>
  );
}
