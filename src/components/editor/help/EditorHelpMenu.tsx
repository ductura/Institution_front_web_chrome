"use client";

import { ContextMenu, type MenuPoint } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { anchorBox, OPEN_FROM_MORE } from "../../../../packages/app/src/host/editor/toolbar/toolbar-fit";
import { editorHelpHr } from "../../../lib/i18n/messages.hr";
import { useEscLayer } from "../esc-layers";
import ToolbarMenu, { type MenuItem } from "../ToolbarMenu";
import { SpotlightTour } from "../tour/SpotlightTour";
import { useEditorTour } from "../tour/useEditorTour";
import type { EditorHelpView } from "./EditorHelp";

const HELP = "Pomoć";
const TOUR_ITEM = "tour";
const views = {
  writing: editorHelpHr.writing,
  firstSentence: editorHelpHr.firstSentence,
  recorded: editorHelpHr.recorded,
};
const tour: MenuItem = { key: TOUR_ITEM, label: "Vodič", checked: false, role: "menuitem" };
const items: MenuItem[] = [tour, ...Object.entries(views).map(([key, label]) => ({ key, label, checked: false, role: "menuitem" as const }))];
const OPEN_GUIDE = "ductura:open-editor-guide";

/** Starts the tour from anywhere in the toolbar (the command palette uses it). */
export function requestEditorGuide() {
  document.querySelector("[data-student-tools]")?.dispatchEvent(new Event(OPEN_GUIDE));
}

export function EditorHelpMenu({ editor, onSelect, scope = null }: { editor: Editor | null; scope?: string | null; onSelect: (view: EditorHelpView) => void }) {
  const [open, setOpen] = useState(false);
  // ED-DIZ: folded into Više, the box is hidden, so its own list cannot show; the same items open at Više instead.
  const [moreAt, setMoreAt] = useState<MenuPoint | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const guide = useEditorTour(scope);
  useEscLayer(moreAt !== null, () => setMoreAt(null));
  useEffect(() => {
    const toolbar = menu.current?.closest("[data-student-tools]");
    if (!toolbar) return;
    toolbar.addEventListener(OPEN_GUIDE, guide.start);
    return () => toolbar.removeEventListener(OPEN_GUIDE, guide.start);
  }, [guide.start]);
  useEffect(() => {
    const box = menu.current;
    if (!box) return;
    // After Više's own menu has closed and given the focus back, so this one keeps it.
    const openAtMore = () => requestAnimationFrame(() => {
      const at = anchorBox(box);
      setMoreAt({ x: at.left, y: at.bottom });
    });
    box.addEventListener(OPEN_FROM_MORE, openAtMore);
    return () => box.removeEventListener(OPEN_FROM_MORE, openAtMore);
  }, []);
  const choose = (key: string) => {
    if (key === TOUR_ITEM) guide.start();
    else if (Object.hasOwn(views, key)) onSelect(key as EditorHelpView);
  };
  // Through the view: the focus of the bare element makes ProseMirror scroll the sheet to the cursor.
  const focusText = () => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return false;
    editor.view.focus();
    return true;
  };
  return <>
    <div ref={menu} data-tool="help" title={HELP}>
      <ToolbarMenu label={HELP} menuLabel={HELP} items={items} roving="editor-help" tabIndex={0}
        open={open} onOpenChange={setOpen} onSelect={(key) => {
          choose(key);
          return "close-return";
        }} />
    </div>
    <ContextMenu anchor={moreAt} label={HELP} entries={items.map((item) => ({ kind: "item", id: item.key, label: item.label }))}
      onClose={() => setMoreAt(null)} onSelect={(key) => { setMoreAt(null); choose(key); }} />
    {guide.open && <SpotlightTour steps={guide.steps} startAt={guide.startAt} onClose={guide.close} focusText={focusText} />}
  </>;
}
