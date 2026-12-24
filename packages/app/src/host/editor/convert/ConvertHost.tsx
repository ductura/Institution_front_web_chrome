"use client";

// ED-POB-99: "Pretvori u". The list of kinds opens at the caret; a conversion that keeps everything happens at once, and
// what the new form cannot carry is shown first, so nothing disappears without the student's yes. Lines with | become a
// table, whose title window (ED-POB-94) then opens: the faculties ask for a number and a title on every table.
import type { Editor } from "@tiptap/core";
import { Button, ContextMenu, Dialog, type MenuEntry } from "@ductura/ui";
import { useEffect, useState } from "react";

import { originOfText } from "@/components/editor/origin/origin-query";
import { useEscLayer } from "@/components/editor/esc-layers";
import { convertTargets, currentKind, planConversion, type Blocked, type ConvertTarget, type Loss } from "../../../../../editor-core/src/editor/convert-block";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { askForCaption } from "../caption/caption-edit";
import { Foot } from "../shell/sample-parts";
import { CONVERT_EVENT } from "./ask-to-convert";
import { convertHr as t } from "./messages.hr";

type Asked = { readonly target: ConvertTarget; readonly blocked: Blocked } | { readonly target: ConvertTarget; readonly blocked: null; readonly losses: readonly Loss[] };

const BOXES = "boxes";

/** The kinds, with the seven boxes behind one item: on a phone the whole list has to fit the screen. */
function entriesOf(editor: Editor, boxes: boolean): MenuEntry[] {
  const now = currentKind(editor.state);
  const targets = convertTargets(editor.state);
  const list = targets.filter((target) => target.startsWith("box:") === boxes).map((target): MenuEntry => ({
    kind: "item", id: target, label: boxes ? t.boxes[target.slice(4)]! : t.targets[target]!,
    disabled: target === now, hint: target === now ? t.now : undefined,
  }));
  if (!boxes && targets.some((target) => target.startsWith("box:"))) list.push({ kind: "item", id: BOXES, label: t.box });
  return [{ kind: "heading", label: boxes ? t.boxHeading : t.menuLabel }, ...list];
}

/** Under the caret, or at the text's own corner when the browser cannot measure it. */
function caretPoint(editor: Editor): { x: number; y: number } {
  try {
    const c = editor.view.coordsAtPos(editor.state.selection.from);
    return { x: c.left, y: c.bottom };
  } catch {
    const r = editor.view.dom.getBoundingClientRect();
    return { x: r.left, y: r.y };
  }
}

export function ConvertHost({ editor }: { editor: Editor }) {
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; entries: readonly MenuEntry[] } | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [said, setSaid] = useState("");
  const toast = useStudentToast();
  const writable = () => !editor.isDestroyed && editor.isEditable;

  const convert = (target: ConvertTarget, agreed: readonly Loss[] | null) => {
    if (!writable()) return;
    // Planned again at the moment of the change: the text may have changed while the window was open.
    const plan = planConversion(editor.state, target, (from, to) => originOfText(editor, from, to));
    if (plan.blocked !== null) return setAsked({ target, blocked: plan.blocked });
    if (plan.losses.some((loss) => !agreed?.includes(loss))) return setAsked({ target, blocked: null, losses: plan.losses });
    setAsked(null);
    const before = editor.state.doc;
    editor.view.dispatch(plan.tr.scrollIntoView());
    if (editor.state.doc.eq(before)) return toast(t.refused, "error");
    setSaid(t.done(target.startsWith("box:") ? t.boxes[target.slice(4)]! : t.targets[target]!));
    const { tablePos } = plan;
    // A closing window hands the focus back to its button, which may be gone with the table: the text takes it after that.
    requestAnimationFrame(() => {
      if (!writable()) return;
      editor.view.focus();
      if (tablePos !== null) askForCaption(editor.view.dom, { pos: tablePos });
    });
  };

  useEffect(() => {
    const dom = editor.view.dom;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAsk = (event: Event) => {
      const target = (event as CustomEvent<ConvertTarget | null>).detail;
      if (editor.isDestroyed || !editor.isEditable) return;
      setSaid(""); // The same words twice in a row would not be said again.
      // The menu that asked closes first and gives the focus back, then the list opens.
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (editor.isDestroyed || !editor.isEditable) return;
        if (target) convert(target, null);
        else setMenu({ at: caretPoint(editor), entries: entriesOf(editor, false) });
      }, 0);
    };
    dom.addEventListener(CONVERT_EVENT, onAsk);
    return () => { clearTimeout(timer); dom.removeEventListener(CONVERT_EVENT, onAsk); };
    // `convert` reads the editor's own state when it runs.
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEscLayer(menu !== null, () => setMenu(null));
  const close = () => setAsked(null);
  const leave = () => { close(); requestAnimationFrame(() => { if (!editor.isDestroyed) editor.view.focus(); }); };
  return <>
    <p role="status" className="visually-hidden">{said}</p>
    <ContextMenu anchor={menu?.at ?? null} entries={menu?.entries ?? []} label={t.menuLabel} onClose={() => setMenu(null)}
      onSelect={(id) => {
        setTimeout(() => {
          if (id !== BOXES) convert(id as ConvertTarget, null);
          else if (writable()) setMenu({ at: caretPoint(editor), entries: entriesOf(editor, true) });
        }, 0);
      }} />
    {asked && (
      <Dialog open sheet title={asked.blocked === null ? t.lossTitle : t.blockedTitle} onClose={leave}
        actions={asked.blocked === null ? undefined : <Button onClick={leave}>{t.close}</Button>}>
        {asked.blocked !== null ? <p>{t.blocked[asked.blocked]}</p> : <>
          <p>{t.lossIntro}</p>
          <ul>{asked.losses.map((loss) => <li key={loss}>{t.losses[loss]}</li>)}</ul>
          <Foot cancel={t.cancel} onCancel={leave} label={t.convert} icon="Check" onPrimary={() => convert(asked.target, asked.losses)} />
        </>}
      </Dialog>
    )}
  </>;
}
