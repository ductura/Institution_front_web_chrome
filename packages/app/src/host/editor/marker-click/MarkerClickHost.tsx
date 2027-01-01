"use client";

// ED-POB-97: the window a heading number or a list marker opens, and the way into "Okvir" for a box name. It only runs
// the commands the toolbar already has (ToolbarCommands) and the window of RichBlocksHost.
import { Button, Dialog, TextField, editorToolbarHr as ui } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { LIST_STYLES, MAX_LIST_START } from "../../../../../editor-core/src/document/document/schema";
import { isEditorV5 } from "../../../../../editor-core/src/editor/extensions-v5";

import type { ToolbarCommands } from "../toolbar/toolbar-model";
import { listAt, parseSign, parseStart, setListChecks, setListSign, setListStart, setListStyle, toggleChecked } from "./list-options";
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
  // Read at each render: a choice closes the window, so there is nothing to keep in step.
  const list = shown === "list" && isEditorV5(editor) ? listAt(editor) : null;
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
      {list && (() => {
        const kind = list.own.node.type.name as keyof typeof LIST_STYLES;
        const label = kind === "orderedItem" ? t.numberStyle : t.bulletStyle;
        return (
          <div role="group" aria-label={label}>
            <p>{label}</p>
            {[null, ...LIST_STYLES[kind]].map((style) => (
              <Button key={style ?? "auto"} tone="quiet" aria-pressed={!list.own.node.attrs.marker && typeof list.own.node.attrs.checked !== "boolean" && (list.own.node.attrs.listStyle ?? null) === style} onClick={() => {
                setListStyle(editor, style);
                close();
              }}>{style === null ? t.automatic : t.styles[style]}</Button>
            ))}
          </div>
        );
      })()}
      {list?.own.node.type.name === "bulletItem" && (() => {
        const checked: unknown = list.own.node.attrs.checked;
        return (
          <div role="group" aria-label={t.checks}>
            <p>{t.checks}</p>
            <Button tone="quiet" aria-pressed={typeof checked === "boolean"} onClick={() => {
              setListChecks(editor, typeof checked !== "boolean");
              close();
            }}>{t.checkList}</Button>
            {typeof checked === "boolean" && (
              <Button tone="quiet" aria-pressed={checked} onClick={() => {
                toggleChecked(editor);
                close();
              }}>{t.checked}</Button>
            )}
          </div>
        );
      })()}
      {list?.own.node.type.name === "bulletItem" && (
        <OwnSign key={list.own.pos} initial={(list.own.node.attrs.marker as string | null) ?? ""} onApply={(sign) => {
          setListSign(editor, sign);
          close();
        }} />
      )}
      {list?.own.node.type.name === "orderedItem" && (
        <StartNumber key={list.own.pos} initial={(list.own.node.attrs.start as number | null) ?? null} onApply={(start) => {
          setListStart(editor, start);
          close();
        }} />
      )}
    </Dialog>
  );
  return { dialog };
}

function OwnSign({ initial, onApply }: { initial: string; onApply: (sign: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const sign = parseSign(value);
  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); if (sign !== undefined) onApply(sign); }}>
      <TextField label={t.ownSign} hint={t.ownSignHint} error={sign === undefined ? t.ownSignInvalid : undefined}
        value={value} onChange={(event) => setValue(event.target.value)} />
      <Button type="submit" tone="quiet" disabled={sign === undefined}>{t.apply}</Button>
    </form>
  );
}

function StartNumber({ initial, onApply }: { initial: number | null; onApply: (start: number | null) => void }) {
  const [value, setValue] = useState(initial === null ? "" : String(initial));
  const start = parseStart(value);
  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); if (start !== undefined) onApply(start); }}>
      <TextField label={t.startAt} hint={t.startHint} error={start === undefined ? t.startInvalid(MAX_LIST_START) : undefined}
        inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} />
      <Button type="submit" tone="quiet" disabled={start === undefined}>{t.apply}</Button>
    </form>
  );
}
