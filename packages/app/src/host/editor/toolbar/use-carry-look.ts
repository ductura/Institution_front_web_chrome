// ED-POB-100: the state of "Prenesi oblikovanje". One press takes the look for one place, a second press (so a double
// click on the bar) keeps it for more, a third or Esc ends it. The place is a click on a word, a selection by mouse, or
// a selection by keyboard and Enter.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";

import { useEscLayer } from "@/components/editor/esc-layers";
import { applyLook, readLook, type Look } from "./format-look";
import { toolbarBehaviourHr as t } from "./messages.hr";

type Carried = { editor: Editor; look: Look; keep: boolean };

// Only the student toolbar offers this gesture. Never carry the look to a different work.
const painters = new WeakMap<Editor, (keep: boolean) => void>();
export const painterFor = (editor: Editor) => painters.get(editor);

export function useCarryLook(editor: Editor | null, writeOk: boolean, say: (text: string) => void): { active: boolean; press: () => void } {
  const [stored, setCarried] = useState<Carried | null>(null);
  const carried = stored?.editor === editor ? stored : null;
  const end = () => setCarried(null);
  const active = carried !== null && writeOk;
  useEscLayer(active, end, { returnTo: false });
  useEffect(() => { if (!writeOk || stored?.editor !== editor) setCarried(null); }, [writeOk, stored, editor]);
  const applying = useRef(false);

  useEffect(() => {
    if (!active || !carried || !editor || editor.isDestroyed) return;
    const { view } = editor;
    const give = () => {
      if (editor.isDestroyed) return;
      const tr = applyLook(view.state, carried.look);
      applying.current = true;
      if (tr) view.dispatch(tr);
      applying.current = false;
      if (!carried.keep) end();
    };
    // The editor hears of the new selection a moment after the press; a tap on a touchpad is over before that. So the look
    // is given once the press is over and the selection has come, or a moment later when the press left it as it was.
    // The button may come up outside the sheet after a drag.
    let press: "none" | "down" | "selected" | "up" = "none";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveIn = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => { press = "none"; give(); }, ms); };
    const onDown = (event: MouseEvent) => { clearTimeout(timer); press = event.button === 0 ? "down" : "none"; };
    const onUp = () => {
      if (press === "none") return;
      giveIn(press === "selected" ? 0 : 100);
      press = "up";
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      // A cursor moved by the key before this one is still pending; it is read first, as link-key.ts does.
      try { (view as unknown as { domObserver?: { flush?: () => void } }).domObserver?.flush?.(); } catch { /* the state as it is stays the answer */ }
      give();
    };
    // Who writes on has given up on a look taken for one place; a later click must not change the text by surprise.
    const onChange = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.selectionSet && press === "down") press = "selected";
      else if (transaction.selectionSet && press === "up") giveIn(0);
      if (transaction.docChanged && !applying.current && !carried.keep) end();
    };
    const cursor = view.dom.style.cursor;
    view.dom.style.cursor = "copy";
    view.dom.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);
    view.dom.addEventListener("keydown", onKey, true);
    editor.on("transaction", onChange);
    return () => {
      clearTimeout(timer);
      view.dom.style.cursor = cursor;
      view.dom.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
      view.dom.removeEventListener("keydown", onKey, true);
      editor.off("transaction", onChange);
    };
  }, [active, carried, editor]);

  const press = (keep: boolean) => {
    if (!editor || editor.isDestroyed || !writeOk) return;
    if (carried?.keep) { end(); editor.commands.focus(); return; }
    const look = carried?.look ?? readLook(editor.state);
    if (!look) { say(t.lookNone); return; }
    setCarried({ editor, look, keep: keep || carried !== null });
    editor.commands.focus();
    say(keep || carried ? t.lookKept : t.lookOnce);
  };
  useLayoutEffect(() => {
    if (!editor || !writeOk) return;
    painters.set(editor, press);
    return () => { if (painters.get(editor) === press) painters.delete(editor); };
  });
  return { active, press: () => press(false) };
}
