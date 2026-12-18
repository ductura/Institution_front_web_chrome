"use client";

// ED-CIJELI (C-56, C-67): "Okvir" and "Strani jezik" in Umetni, as the prototype's acad.js offers them. Both run the
// editor's own v4 commands (rich/blocks/block-commands.ts); on a work that is not v4 yet they stay disabled with the reason.

import { Button, Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useState, type ReactNode } from "react";

import {
  applyBox, applyLanguage, boxActive, isBoxKind, LANGUAGE_CODES, removeBox,
} from "@/components/editor/rich/blocks/block-commands";
import { richBlocksMessages as m } from "@/components/editor/rich/blocks/messages.hr";

export type RichBlockItem = { id: "box" | "language"; label: string; disabled: boolean; hint?: string };
export const RICH_BLOCK_IDS = ["box", "language"] as const;

const NEEDS_V4 = "Traži rad u novom obliku dokumenta.";

/** Whether the work can take the node or mark of the block: schema v4 and the editor knows it. */
export function richBlockSupport(editor: Editor | null, schemaVersion: number | undefined, id: "box" | "language"): { enabled: true } | { enabled: false; reason: string } {
  if (!editor || editor.isDestroyed) return { enabled: false, reason: "" };
  const known = id === "box" ? !!editor.schema.nodes.box : !!editor.schema.marks.lang;
  if ((schemaVersion !== 4 && schemaVersion !== 5) || !known) return { enabled: false, reason: NEEDS_V4 };
  if (!editor.isEditable) return { enabled: false, reason: "Rad se ne može uređivati." };
  return { enabled: true };
}

export function useRichBlocks(editor: Editor | null, schemaVersion: number | undefined): {
  items: RichBlockItem[]; open: (id: string) => boolean; dialog: ReactNode;
} {
  const [shown, setShown] = useState<"box" | "language" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const box = richBlockSupport(editor, schemaVersion, "box");
  const language = richBlockSupport(editor, schemaVersion, "language");
  const items: RichBlockItem[] = [
    { id: "box", label: m.boxTitle, disabled: !box.enabled, hint: box.enabled ? undefined : box.reason || undefined },
    { id: "language", label: m.languageTitle, disabled: !language.enabled, hint: language.enabled ? undefined : language.reason || undefined },
  ];
  const open = (id: string): boolean => {
    if (id !== "box" && id !== "language") return false;
    if (!(id === "box" ? box : language).enabled) return false;
    setNotice(null);
    setShown(id);
    return true;
  };
  const close = () => { setShown(null); editor?.commands.focus(); };
  const live = !!editor && !editor.isDestroyed;
  const active = live ? boxActive(editor) : null;
  const dialog = shown === null || !live ? null : shown === "box" ? (
    <Dialog open sheet title={m.boxTitle} onClose={close} actions={<Button tone="quiet" onClick={close}>{m.cancel}</Button>}>
      <p>{m.boxHint}</p>
      <div role="group" aria-label={m.boxTitle}>
        {Object.entries(m.boxKinds).map(([kind, label]) => (
          <Button key={kind} tone="quiet" aria-pressed={active === kind} onClick={() => {
            if (!isBoxKind(kind) || !applyBox(editor, kind)) { setNotice(m.boxNeedsParagraph); return; }
            close();
          }}>{label}</Button>
        ))}
        {active && <Button tone="quiet" onClick={() => { removeBox(editor); close(); }}>{m.boxRemove}</Button>}
      </div>
      <p role="status">{notice ?? ""}</p>
    </Dialog>
  ) : (
    <Dialog open sheet title={m.languageTitle} onClose={close} actions={<Button tone="quiet" onClick={close}>{m.cancel}</Button>}>
      <p>{m.languageHint}</p>
      <div role="group" aria-label={m.languageTitle}>
        {LANGUAGE_CODES.map((code) => (
          <Button key={code} tone="quiet" onClick={() => {
            if (!applyLanguage(editor, code)) { setNotice(m.languageNeedsSelection); return; }
            close();
          }}>{m.languages[code]}</Button>
        ))}
        <Button tone="quiet" onClick={() => { applyLanguage(editor, null); close(); }}>{m.languageRemove}</Button>
      </div>
      <p role="status">{notice ?? ""}</p>
    </Dialog>
  );
  return { items, open, dialog };
}
