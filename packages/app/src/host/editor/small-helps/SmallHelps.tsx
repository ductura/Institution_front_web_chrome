"use client";

// NAR-10: the two small helps that stand with the offers after a paste (PasteOffers): "Poništi" right after a table
// was removed or a chapter moved, and the key of a tool that keeps being clicked.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { isHistoryTransaction, undo } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { useEffect, useState } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";

import { smallHelpsHr as t } from "./messages.hr";
import { countClick, keysToRead, turnTipsOff } from "./shortcut-tip";
import styles from "./SmallHelps.module.css";
import { structureChange, type StructureChange } from "./structure-change";

export function SmallHelps() {
  const editor = useLocalEditor();
  return <>{editor ? <UndoOffer editor={editor} /> : null}<ShortcutTip /></>;
}

export function UndoOffer({ editor }: { editor: Editor }) {
  const [offer, setOffer] = useState<{ kind: StructureChange; doc: unknown } | null>(null);
  useEscLayer(offer !== null, () => setOffer(null), { background: true, behindDialogs: true });

  useEffect(() => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return;
      const own = editor.isEditable && !isHistoryTransaction(transaction)
        && transaction.getMeta("addToHistory") !== false && !transaction.getMeta("preventUpdate");
      const kind = own ? structureChange(transaction.before, transaction.doc) : null;
      // Any later change takes the offer away: "Poništi" would then take back something else.
      setOffer(kind ? { kind, doc: editor.state.doc } : null);
    };
    editor.on("transaction", onTransaction);
    return () => { editor.off("transaction", onTransaction); };
  }, [editor]);

  if (!offer) return null;
  const takeBack = () => {
    setOffer(null);
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== offer.doc) return;
    undo(editor.state, editor.view.dispatch);
    editor.commands.focus();
  };
  return (
    <p className={styles.line} data-undo-offer="">
      <span role="status">{t[offer.kind]}</span>
      <Button tone="quiet" size="dense" onClick={takeBack}>{t.undo}</Button>
    </p>
  );
}

export function ShortcutTip() {
  const [tip, setTip] = useState<string | null>(null);
  useEscLayer(tip !== null, () => setTip(null), { background: true, behindDialogs: true });

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // Mouse only: a key press has no click count, and a finger has no keyboard to be told about.
      if (event.detail === 0 || (event as PointerEvent).pointerType === "touch" || !(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLElement>('[role="toolbar"] button[aria-keyshortcuts]');
      const name = button?.getAttribute("aria-label") || button?.textContent?.trim();
      if (!button || !name || !countClick(window.localStorage, name)) return;
      const mac = /Mac|iPhone|iPad/.test(navigator.platform);
      setTip(t.tip(keysToRead(button.getAttribute("aria-keyshortcuts")!, mac), name));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!tip) return null;
  return (
    <p className={styles.line} data-shortcut-tip="">
      <span role="status">{tip}</span>
      <Button tone="quiet" size="dense" onClick={() => { turnTipsOff(window.localStorage); setTip(null); }}>{t.tipOff}</Button>
      <Button tone="quiet" size="dense" onClick={() => setTip(null)}>{t.close}</Button>
    </p>
  );
}
