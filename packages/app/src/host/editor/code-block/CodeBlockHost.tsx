"use client";

// WEB-V21-STEM-KOD-BLOK: blok koda u studentskom editoru. `useCodeBlockHost` crta blokove (brojevi redaka,
// naslov ispisa, bojenje lokalnom bibliotekom), otvara dijalog za „Blok koda…” i primjenjuje rezultat kroz
// code-commands. Kod ostaje tekst. Uvoz odabranih redaka prolazi kroz kontrolnu točku rada.
// Akcije uz blok (npr. „Pokreni testove”) dolaze preko prop-a `actions`, koji puni zadatak 13.
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { CodeBlockDialog } from "./CodeBlockDialog.tsx";
import { codeBlockPos, currentCodeBlockProps, insertCodeBlock, updateCodeBlock, type CodeBlockProps } from "./code-commands.ts";
import { CODE_BLOCK_EVENT, codeBlockAvailability, codeViewKey, codeViewPlugin, supportsCodeBlocks, type CodeBlockActions, type CodeBlockAvailability, type CodeBlockEventDetail } from "./code-view.ts";
import { codeBlockHr as t } from "./messages.hr.ts";

type Session = { pos: number | null; initial: CodeBlockProps | null };

export type CodeBlockHostApi = {
  availability: CodeBlockAvailability;
  /** Otvara dijalog za novi blok (ili za blok oko odabira, `change`); false kad je stavka isključena. */
  open: (change?: boolean) => boolean;
  /** Stoji li odabir u bloku koda (za stavku „Svojstva bloka koda…”). */
  inBlock: boolean;
  dialog: ReactNode;
};

/** `toast` tells the result of a block's clipboard button (prototype stem.js `stCopy`). */
export function useCodeBlockHost(editor: Editor | null, schemaVersion: number | undefined, actions?: CodeBlockActions, toast?: (text: string) => void): CodeBlockHostApi {
  const live = !!editor && !editor.isDestroyed;
  const availability: CodeBlockAvailability = live ? codeBlockAvailability(editor.schema, schemaVersion, editor.isEditable) : { enabled: false, reason: "" };
  const [session, setSession] = useState<Session | null>(null);
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const supported = live && supportsCodeBlocks(editor.schema, schemaVersion);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !supported) return;
    // A new `actions` re-registers the plugin, which makes ProseMirror redraw every block (new buttons, no stale `run`).
    editor.registerPlugin(codeViewPlugin(() => actions));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(codeViewKey); };
  }, [editor, supported, actions]);

  const open = useCallback((change = false) => {
    if (!available.current || !editor) return false;
    if (change) {
      const pos = codeBlockPos(editor);
      if (pos === null) return false;
      setSession({ pos, initial: currentCodeBlockProps(editor) });
    } else setSession({ pos: null, initial: null });
    return true;
  }, [editor]);

  // A block's header (language ▾, Naslov) opens the dialog for that block; its clipboard button reports back.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  useEffect(() => {
    if (!editor || editor.isDestroyed || !supported) return;
    const dom = editor.view.dom;
    const onBlock = (event: Event) => {
      const detail = (event as CustomEvent<CodeBlockEventDetail>).detail;
      if (detail.kind === "copied") { toastRef.current?.(detail.ok ? t.copied : t.copyFailed); return; }
      if (!available.current || editor.isDestroyed) return;
      editor.chain().setTextSelection(detail.pos + 1).run();
      open(true);
    };
    dom.addEventListener(CODE_BLOCK_EVENT, onBlock);
    return () => dom.removeEventListener(CODE_BLOCK_EVENT, onBlock);
  }, [editor, supported, open]);

  const confirm = (props: CodeBlockProps): boolean => {
    if (!session) return false;
    const applied = session.pos === null ? insertCodeBlock(editor, props) : updateCodeBlock(editor, session.pos, props);
    if (applied) { setSession(null); editor?.commands.focus(); }
    return applied;
  };
  const dialog = session
    ? <CodeBlockDialog open newBlockEditor={session.pos === null && availability.enabled ? editor : null} initial={session.initial} onConfirm={confirm} onClose={() => { setSession(null); editor?.commands.focus(); }} />
    : null;
  return { availability, open, inBlock: live && codeBlockPos(editor) !== null, dialog };
}
