"use client";

// ED-84: umetanje tablice u studentskom editoru (samo v4). `useTableHost` otvara dijalog za „Tablica…” i umeće
// tablicu kroz `insertTable`; v3 rad i rad koji se ne može uređivati dobivaju isključenu stavku s razlogom.
import type { Editor } from "@tiptap/core";
import { useCallback, useRef, useState, type ReactNode } from "react";

import type { TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { TableDialog } from "./TableDialog.tsx";
import { insertTable, tableAvailability, type TableAvailability } from "./table-commands.ts";

export type TableHostApi = {
  availability: TableAvailability;
  /** Otvara dijalog za novu tablicu; false kad je stavka isključena. */
  open: () => boolean;
  dialog: ReactNode;
};

export function useTableHost(editor: Editor | null, schemaVersion: number | undefined): TableHostApi {
  const live = !!editor && !editor.isDestroyed;
  const availability: TableAvailability = live ? tableAvailability(editor.schema, schemaVersion, editor.isEditable) : { enabled: false, reason: "" };
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const [opened, setOpened] = useState(false);

  const open = useCallback(() => {
    if (!available.current) return false;
    setOpened(true);
    return true;
  }, []);

  const close = () => { setOpened(false); if (editor && !editor.isDestroyed) editor.commands.focus(); };
  const confirm = (input: TableInput): boolean => {
    const applied = available.current && insertTable(editor, input);
    if (applied) setOpened(false);
    return applied;
  };
  const dialog = opened ? <TableDialog open onConfirm={confirm} onClose={close} /> : null;
  return { availability, open, dialog };
}
