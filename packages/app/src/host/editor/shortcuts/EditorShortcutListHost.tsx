"use client";

// WEB-1908, mounted by PIL-D8-PRECACI (P-D8): the shortcut list opens from the Prečaci item of the toolbar Prikaz menu
// (ED-PROTO-JEDNAKO H1: the prototype has no such button in the top bar), by the question mark key outside a text field and by Ctrl/Cmd+/ (ED-03, through the editor
// commands); Esc or "Zatvori" closes it (shared Dialog).
// The list is the one definition in shortcut-definitions.ts; the editor commands read it too.
import { useCallback, useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import { ShortcutListDialog } from "@ductura/ui";

import { ORDERED_ITEM } from "../../../../../editor-core/src/lists/ordered-item";

import { SHORTCUT_LIST_EVENT, shortcutListGroups } from "./shortcut-definitions";
import { opensEditorShortcutList } from "./shortcut-key";
import { shortcutGroupsForPlatform } from "../../shared/platform/shortcut-platform";
import { useShortcutPlatform } from "../../shared/platform/use-shortcut-platform";
import { useShortcutSettings } from "../../shell/shortcuts/use-shortcut-settings";

/**
 * ED-T2: whether the page's editor holds the v4 document (the numbered item and the link mark), read when the list
 * opens. TipTap keeps its editor on the text's element; without an editor the list stays whole.
 */
export function pageEditorIsV4(root: ParentNode = document): boolean {
  const dom = root.querySelector('.ProseMirror[contenteditable="true"]') as (Element & { editor?: Editor }) | null;
  const schema = dom?.editor?.schema;
  return !schema || (!!schema.nodes[ORDERED_ITEM] && !!schema.marks.link);
}

export function EditorShortcutListHost({ editable }: { editable: boolean }) {
  const device = useShortcutPlatform();
  // The person's settings: the list shows only what fires under them, and follows a saved change at once.
  const { settings } = useShortcutSettings();
  // The text editor already treats Apple mobile keyboards as Mac for its platform-specific commands.
  const platform = device === "apple-mobile" ? "macos" : device;
  const [open, setOpen] = useState(false);
  const [v4, setV4] = useState(true);
  const [underline, setUnderline] = useState(false);
  const toggle = useCallback(() => {
    setV4(pageEditorIsV4());
    setUnderline(!!document.querySelector('.ProseMirror[contenteditable="true"][data-underline-shortcut="true"]'));
    setOpen((value) => !value);
  }, []);
  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      if (!opensEditorShortcutList(event)) return;
      event.preventDefault();
      toggle();
    };
    // ED-03: Ctrl+/ and the palette's "Prečaci" ask through the editor commands; this list answers.
    const asked = (event: Event) => {
      event.preventDefault();
      toggle();
    };
    document.addEventListener("keydown", on);
    document.addEventListener(SHORTCUT_LIST_EVENT, asked);
    return () => {
      document.removeEventListener("keydown", on);
      document.removeEventListener(SHORTCUT_LIST_EVENT, asked);
    };
  }, [toggle]);
  return (
    <>
      <ShortcutListDialog open={open} groups={shortcutGroupsForPlatform(platform, (mac) => shortcutListGroups(editable, mac, v4, underline, settings))} onClose={() => setOpen(false)} />
    </>
  );
}
