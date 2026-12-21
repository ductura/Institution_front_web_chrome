"use client";

import { ContextMenu } from "@ductura/ui";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";

import { RowAction } from "./RowAction";

/** A press outside closes the menu before the click lands on its button; that click must not open it again. */
const REOPEN_GUARD_MS = 250;

type MoreActionsProps = {
  readonly label: string;
  /** The button's full name, for a list where every row has one ("Više za Ana Ogledna"). */
  readonly name: string;
  readonly disabled?: boolean;
  readonly actions: readonly { readonly label: string; readonly run: () => void }[];
};

/**
 * The row's other actions, one step behind its one quiet action; the menu is the shared `ContextMenu`.
 * It is drawn in the body: a `CalmRow` keeps a transform from its entrance, and a transformed parent, not the
 * window, would be what the menu's fixed position is measured from.
 */
export function MoreActions({ label, name, disabled, actions }: MoreActionsProps) {
  const button = useRef<HTMLButtonElement>(null);
  const closedAt = useRef(0);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const open = () => {
    const box = button.current?.getBoundingClientRect();
    if (box) setAnchor({ x: box.left, y: box.bottom + 4 });
  };
  const close = () => {
    closedAt.current = Date.now();
    setAnchor(null);
    button.current?.focus();
  };
  return (
    <>
      <RowAction ref={button} disabled={disabled} aria-label={name} aria-haspopup="menu" aria-expanded={anchor !== null}
        onClick={() => {
          if (anchor !== null) close();
          else if (Date.now() - closedAt.current >= REOPEN_GUARD_MS) open();
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || anchor !== null) return;
          event.preventDefault();
          open();
        }}>{label}</RowAction>
      {anchor === null ? null : createPortal(
        <ContextMenu anchor={anchor} label={name} onClose={close} onSelect={(id) => actions[Number(id)]?.run()}
          entries={actions.map((action, index) => ({ kind: "item", id: String(index), label: action.label }))} />,
        document.body,
      )}
    </>
  );
}
