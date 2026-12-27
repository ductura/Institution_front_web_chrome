"use client";

// ED-POB-97: the window a heading number or a list marker opens, and the way into "Okvir" for a box name. It only runs
// the commands the toolbar already has (ToolbarCommands) and the window of RichBlocksHost.
import { Button, Dialog, editorToolbarHr as ui } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import type { ToolbarCommands } from "../toolbar/toolbar-model";
import { MARKER_EVENT, markerClickKey, markerClickPlugin, type MarkerDetail } from "./marker-click";
import { markerClickHr as t } from "./messages.hr";

type Choice = { label: string; pressed: boolean; run: () => void };

export function useMarkerClick(editor: Editor | null, writeOk: boolean, commands: () => ToolbarCommands, openBox: () => void) {
  const [shown, setShown] = useState<"heading" | "list" | null>(null);
  const opener = useRef(openBox);
  opener.current = openBox;
  const write = useRef(writeOk);
  write.current = writeOk;

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(markerClickPlugin());
    const dom = editor.view.dom;
    const onMarker = (event: Event) => {
      const { kind, pos } = (event as CustomEvent<MarkerDetail>).detail;
      if (!write.current || editor.isDestroyed) return;
      editor.chain().setTextSelection(Math.min(pos + (kind === "box" ? 1 : 0), editor.state.doc.content.size)).run();
      if (kind === "box") opener.current();
      else setShown(kind);
    };
    dom.addEventListener(MARKER_EVENT, onMarker);
    return () => {
      dom.removeEventListener(MARKER_EVENT, onMarker);
      if (!editor.isDestroyed) editor.unregisterPlugin(markerClickKey);
    };
  }, [editor]);

  const close = () => { setShown(null); editor?.commands.focus(); };
  if (shown === null || !editor || editor.isDestroyed) return { dialog: null };

  const run = commands();
  const paragraph: Choice = { label: t.plain, pressed: false, run: () => {
    if (editor.isActive("bulletItem")) run.toggleBulletList();
    else if (editor.isActive("orderedItem")) run.toggleNumberedList();
    else run.setBlock("paragraph");
  } };
  const level = (value: 2 | 3, label: string): Choice => ({
    label, pressed: editor.isActive("heading", { level: value }), run: () => run.setBlock(value === 2 ? "heading2" : "heading3"),
  });
  const choices: Choice[] = shown === "heading"
    ? [level(2, ui.heading2), level(3, ui.heading3), paragraph]
    : [
      { label: t.bulletList, pressed: editor.isActive("bulletItem"), run: () => run.toggleBulletList() },
      ...(editor.schema.nodes.orderedItem
        ? [{ label: t.numberedList, pressed: editor.isActive("orderedItem"), run: () => run.toggleNumberedList() }] : []),
      paragraph,
    ];
  const title = shown === "heading" ? t.headingTitle : t.listTitle;
  const dialog = (
    <Dialog open sheet title={title} onClose={close} actions={<Button tone="quiet" onClick={close}>{t.cancel}</Button>}>
      <div role="group" aria-label={title}>
        {choices.map((choice) => (
          <Button key={choice.label} tone="quiet" aria-pressed={choice.pressed} onClick={() => {
            if (!choice.pressed) choice.run();
            close();
          }}>{choice.label}</Button>
        ))}
      </div>
    </Dialog>
  );
  return { dialog };
}
