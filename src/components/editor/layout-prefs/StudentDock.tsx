"use client";

import { useEffect, useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { toolbarGlyph } from "../../../../packages/app/src/host/editor/toolbar/ToolbarGlyph";
import { requestDialog, useDialogOffered } from "../commands/dialog-request";
import { BLOCK_STYLES, blockStyleOf, stateOf, TOOLS } from "../EditorToolbarFor";
import { useLocalEditorIfAny } from "../LocalDocument";
import styles from "../SidePanels.module.css";
import type { PanelGroup } from "./preferences";

export type DockPart = "contents" | "sources" | "write" | "mentor" | "check";

/** STUD-1: which panel group each dock button opens; "Sadržaj" is the structure drawer, "Piši" the sheet. */
export const DOCK_GROUPS: Readonly<Partial<Record<DockPart, PanelGroup>>> = { sources: "sources", mentor: "comments", check: "review" };

// Lucide paths from the student prototype. See packages/app/public/ogledni-rad/vendor/lucide-LICENSE.txt.
const marks: Record<DockPart, string> = {
  contents: "M8 5h13M13 12h8M13 19h8M3 10a2 2 0 0 0 2 2h3M3 5v12a2 2 0 0 0 2 2h3",
  sources: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  write: "M13 21h8M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
  mentor: "M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2zM20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1",
  check: "M13 5h8M13 12h8M13 19h8M3 17l2 2 4-4M3 7l2 2 4-4",
};

/**
 * The phone's bottom dock (STUD-1, student package workspace.js `dock()`): Sadržaj, Izvori, Piši, Mentor, Provjera.
 * Each button opens what the header's two side buttons and the panel's tabs open; nothing is reachable only here.
 * A group switched off in "Prilagodi desni panel" has no button.
 * `inSheet`: the same dock at the foot of the open bottom sheet (Daniel 13. 12.: it stays in sight, as in the package,
 * whose sheet ends above the dock). The modal sheet makes the page's dock inert, so the sheet carries its own.
 */
export function StudentDock({ active, shown, onPick, inSheet = false, readOnly = false, newComment }: {
  /** The open part; null while the sheet shows a group without a dock button (Komentari, Asistent). */
  active: DockPart | null;
  shown: readonly PanelGroup[];
  onPick: (part: DockPart) => void;
  inSheet?: boolean;
  readOnly?: boolean;
  newComment?: () => void;
}) {
  const editor = useLocalEditorIfAny();
  const nav = useRef<HTMLElement>(null);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    // WebKit can deliver touch events with zero reported touch points.
    const touch = navigator.maxTouchPoints > 0 || window.matchMedia?.("(pointer: coarse)").matches;
    if (inSheet || active !== "write" || !editor || editor.isDestroyed || !touch) {
      setTyping(false);
      return;
    }
    const field = editor.view.dom;
    const track = (target: EventTarget | null) => {
      if (target instanceof Node && nav.current?.contains(target)) return;
      setTyping(target === field && editor.isEditable && !!document.querySelector("[data-student-tools]"));
    };
    const enter = (event: FocusEvent) => track(event.target);
    const leave = (event: FocusEvent) => track(event.relatedTarget);
    track(document.activeElement);
    document.addEventListener("focusin", enter);
    document.addEventListener("focusout", leave);
    return () => {
      document.removeEventListener("focusin", enter);
      document.removeEventListener("focusout", leave);
    };
  }, [editor, active, inSheet]);
  if (typing && !inSheet && active === "write" && editor && !editor.isDestroyed && editor.isEditable) {
    return <nav ref={nav} className={`${styles.dock} ${styles.typingDock}`} aria-label="Alati za pisanje" data-student-dock="">
      <TypingKeys editor={editor} mentor={shown.includes("comments") ? () => onPick("mentor") : undefined} dismiss={() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        setTyping(false);
      }} />
    </nav>;
  }
  const parts = (Object.keys(marks) as DockPart[]).filter((part) => {
    const group = DOCK_GROUPS[part];
    return group === undefined || shown.includes(group);
  });
  return <nav ref={nav} className={inSheet ? `${styles.dock} ${styles.sheetDock}` : styles.dock} aria-label={t.dock.label}
    data-student-dock={inSheet ? "sheet" : ""} data-comment-dock={newComment ? "" : undefined}>
    {parts.map((part) => newComment && part === "write" ?
      <button key={part} type="button" data-dock="comment" onMouseDown={event => event.preventDefault()} onClick={newComment}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.75" strokeLinecap="round"><path d="M5 12h14M12 5v14" /></svg>
        <span>Komentar</span>
      </button> : <button key={part} type="button" aria-current={part === active ? "true" : undefined}
      data-dock={part} onClick={() => onPick(part)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={readOnly && part === "write" ? marks.sources : marks[part]} /></svg>
      <span>{newComment && part === "mentor" ? messagesHr.workspace.tabComments : readOnly && part === "write" ? "Čitaj" : t.dock[part]}</span>
    </button>)}
  </nav>;
}

// Wide phones use the toolbar instead of the portrait dock.
export function LandscapeKeyboardButton() {
  const editor = useLocalEditorIfAny();
  if (!editor || editor.isDestroyed) return null;
  return <button type="button" className={styles.landscapeKeyboard} aria-label="Spusti tipkovnicu" title="Spusti tipkovnicu"
    onMouseDown={event => event.preventDefault()} onClick={() => {
      if (!editor.isDestroyed && editor.isEditable) editor.view.dom.blur();
    }}>
    {toolbarGlyph("dock:keyboard")}
  </button>;
}

// Use the same editor commands and the toolbar's own handlers, including tools folded into Više.
// Keep the text selection while tapping the keys and preserve native keyboard access to each key.
function TypingKeys({ editor, dismiss, mentor }: { editor: Editor; dismiss: () => void; mentor?: () => void }) {
  const hasSelection = useEditorState({ editor, selector: ({ editor }) => !editor.state.selection.empty });
  const state = useEditorState({ editor, selector: ({ editor }) => stateOf(editor) });
  const palette = useDialogOffered("palette");
  const tool = (id: "undo" | "bold") => TOOLS.find(item => item.key === id)!.run(editor);
  const row = (id: "cite" | "insert" | "comment") =>
    document.querySelector<HTMLButtonElement>(`[data-student-tools] button[data-tool="${id}"]`)?.click();
  const key = (name: string, label: string, run: () => void, disabled = false) => (
    <button type="button" data-dock={name === "mentor" ? "mentor" : undefined} aria-label={label} title={label} disabled={disabled || !state.editable}
      aria-pressed={name === "bold" ? state.bold : undefined}
      onMouseDown={event => event.preventDefault()} onClick={() => {
        if (!editor.isDestroyed && editor.isEditable) run();
      }}>
      {toolbarGlyph(name) ?? toolbarGlyph(`dock:${name}`)}
    </button>
  );
  return <>
    {key("undo", messagesHr.toolbar.undo, () => tool("undo"), !state.canUndo)}
    {key("bold", messagesHr.toolbar.bold, () => tool("bold"))}
    <label className={styles.typingStyle}>
      {toolbarGlyph("dock:style")}
      <select aria-label={messagesHr.toolbar.blockStyle} value={blockStyleOf(state) ?? ""} disabled={!state.editable}
        onChange={event => {
          if (!editor.isDestroyed && editor.isEditable) BLOCK_STYLES.find(item => item.key === event.currentTarget.value)?.run(editor);
        }}>
        <option value="" disabled>—</option>
        {BLOCK_STYLES.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>
    {key("cite", "Umetni navod", () => row("cite"))}
    {key("insert", "Umetni", () => row("insert"))}
    {key("comment", "Pitanje mentoru", () => row("comment"))}
    {hasSelection && mentor && key("mentor", t.dock.mentor, mentor)}
    {key("more", "Svi alati", () => requestDialog("palette"), !palette)}
    {key("keyboard", "Spusti tipkovnicu", dismiss)}
  </>;
}


