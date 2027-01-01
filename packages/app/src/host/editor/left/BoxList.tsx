"use client";

// ED-POB-49: the work's definitions and theorems (every box kind), numbered as cross-references name them, each
// leading to its place. Nothing shows while the work has none.
import type { Editor } from "@tiptap/core";
import { Button } from "@ductura/ui";

import { crossReferenceTargets } from "../../../../../editor-core/src/editor/cross-references";
import { preview } from "./left-model";
import { jumpToBlock } from "../right/jump";
import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { leftHr as t } from "./messages.hr";
import styles from "./Left.module.css";

type Box = { readonly id: string; readonly label: string; readonly text: string };

function boxesOf(editor: Editor): readonly Box[] {
  const { doc } = editor.state;
  return crossReferenceTargets(doc).filter((target) => target.group === "boxes")
    .map((target) => {
      const node = doc.nodeAt(target.pos);
      return { id: target.id, label: target.label, text: node ? node.textBetween(0, node.content.size, " ") : "" };
    });
}

const same = (a: readonly Box[], b: readonly Box[]) =>
  a.length === b.length && a.every((box, i) => box.id === b[i]!.id && box.label === b[i]!.label && box.text === b[i]!.text);

const NONE: readonly Box[] = [];

export function BoxList({ editor }: { editor: Editor | null }) {
  const boxes = useEditorRead(editor, boxesOf, NONE, same);
  if (boxes.length === 0) return null;
  // Resolved in the live document at the click: the place read for the list may have moved since.
  const go = (id: string) => {
    if (!editor || editor.isDestroyed) return;
    const target = crossReferenceTargets(editor.state.doc).find((found) => found.id === id);
    if (target) jumpToBlock(editor, target.pos + 1); // inside the box's first paragraph; closes the panel on a phone
  };
  return (
    <>
      <h3>{t.figures.boxes}</h3>
      <ol className={`${styles.list} ${styles.places}`}>
        {boxes.map((box) => (
          <li key={box.id}>
            <Button tone="quiet" title={t.figures.go} onClick={() => go(box.id)}>
              {box.label}{box.text ? `, ${preview(box.text, 20)}` : ""}
            </Button>
          </li>
        ))}
      </ol>
    </>
  );
}
