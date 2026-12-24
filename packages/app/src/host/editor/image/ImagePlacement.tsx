"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { Button, Dialog } from "@ductura/ui";
import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar";
import { askForCaption } from "../caption/caption-edit";
import { captionHr } from "../caption/messages.hr";
import { imageHostHr as t } from "./messages.hr";
import type { DragAlign } from "./resize-width";
import styles from "./ImagePlacement.module.css";

function current(editor: Editor) {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const selection = editor.state.selection;
  return selection instanceof NodeSelection && selection.node.type.name === "image" ? selection : null;
}

function Placement({ editor, selection, close }: { editor: Editor; selection: NodeSelection; close: () => void }) {
  const [align, setAlign] = useState<DragAlign>(selection.node.attrs.align);
  const [width, setWidth] = useState<number>(selection.node.attrs.widthPercent);
  const [wrap, setWrap] = useState(false);
  const [stale, setStale] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const following = selection.$to.nodeAfter;
  const excerpt = following?.type.name === "paragraph" ? following.textContent.slice(0, 600) : "";
  useEffect(() => {
    if (editor.isDestroyed || !canvas.current) return;
    const block = editor.view.nodeDOM(selection.from);
    const original = block instanceof HTMLElement ? block.querySelector("canvas") : null;
    if (!original || original.hidden || !original.width || !original.height) return;
    const copy = canvas.current;
    const scale = Math.min(1, 960 / Math.max(original.width, original.height));
    copy.width = Math.max(1, Math.round(original.width * scale));
    copy.height = Math.max(1, Math.round(original.height * scale));
    const context = copy.getContext("2d");
    if (context) { context.drawImage(original, 0, 0, copy.width, copy.height); setDrawn(true); }
  }, [editor, selection]);
  const apply = () => {
    if (current(editor) !== selection) { setStale(true); return; }
    const tr = closeHistory(editor.state.tr);
    tr.setNodeMarkup(selection.from, undefined, { ...selection.node.attrs, align, widthPercent: width });
    tr.setSelection(NodeSelection.create(tr.doc, selection.from));
    editor.view.dispatch(tr);
    close();
  };
  const floating = wrap && align !== "center" && width <= 70 && !!excerpt;
  return <Dialog open sheet title={t.placement} onClose={close} error={stale ? t.changed : undefined} actions={<>
    <Button tone="quiet" onClick={close}>{t.cancelPlacement}</Button>
    <Button disabled={stale || (align === selection.node.attrs.align && width === selection.node.attrs.widthPercent)}
      onClick={apply}>{t.apply}</Button>
  </>}>
    <div className={styles.layout}>
      <div>
        <div className={styles.controls}>
          {(["left", "center", "right"] as const).map((side) =>
            <Button key={side} tone="quiet" aria-pressed={align === side} onClick={() => setAlign(side)}>{t[side]}</Button>)}
        </div>
        <label className={styles.width}>{t.imageWidth} · {width} %
          <input type="range" min={20} max={100} value={width} onChange={(e) => setWidth(e.currentTarget.valueAsNumber)} />
        </label>
        {excerpt && <>
          <label className={styles.wrap}><input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.currentTarget.checked)} />
            {t.wrap}</label>
          {wrap && <p className={styles.note} role="status">{floating ? t.previewOnly : t.wrapHint}</p>}
        </>}
      </div>
      <div className={styles.preview}>
        <div className={styles.picture} data-side={align} data-wrap={floating || undefined} style={{ width: width + "%" }}>
          <canvas aria-hidden="true" ref={canvas} hidden={!drawn} />
          {!drawn && <span>{selection.node.attrs.title || t.altFallback}</span>}
        </div>
        {excerpt}
      </div>
    </div>
  </Dialog>;
}

export function ImagePlacement({ editor }: { editor: Editor }) {
  const selected = useSyncExternalStore((sync) => {
    editor.on("transaction", sync); editor.on("update", sync);
    return () => { editor.off("transaction", sync); editor.off("update", sync); };
  }, () => current(editor), () => null);
  const [target, setTarget] = useState<NodeSelection | null>(null);
  if (!selected && !target) return null;
  return <BelowBar>
    <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => setTarget(selected)}>{t.placement}</Button>
    {selected && <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => askForCaption(editor.view.dom, { pos: selected.from })}>{captionHr.open}</Button>}
    {target && <Placement editor={editor} selection={target} close={() => setTarget(null)} />}
  </BelowBar>;
}
