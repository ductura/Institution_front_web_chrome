"use client";

import { useCallback, useContext, useEffect, useRef, useState, Suspense, type ReactNode } from "react";
import { useEditorState } from "@tiptap/react";
import { Button, ShortcutsDialog } from "@ductura/ui";

import { canGoBack, canGoForward, goBack, goForward } from "../crossref/jump-trail";
import { FocusModeState, toggleFocusMode } from "../layout-prefs/focus-mode";
import { requestPanel } from "../layout-prefs/open-panel";
import { askComment } from "../../../../packages/app/src/host/editor/comments/ask-comment";
import { useLocalEditor, useLocalSignedOut } from "../LocalDocument";
import { FindRow } from "../find/FindRow";
import { FindReplaceDialog } from "../find-replace/FindReplaceDialog";
import { BelowBar, BelowBarTarget } from "../layout-prefs/below-bar";
import { lazyPart } from "../../../../packages/app/src/host/shared/lazy-part";
import { OpenFindContext } from "./open-find";
import { editorCommandsHr as t } from "./messages.hr";
import { withBarEntries } from "./bar-entries";
import { paletteActions } from "./palette";
import { useReplayCommand } from "./replay-command";
import { moreEntries } from "../../../../packages/app/src/host/editor/toolbar/more-entries";
import { PALETTE_OPENED, useDialogRequest } from "./dialog-request";
import { withoutHidden } from "./palette-hidden";
import { requestShortcutList } from "./shortcut-definitions";
import { useStudentToast } from "../../../../packages/app/src/host/student/toast/StudentToasts";
import { ariaKeyshortcuts, shellShortcutKeys } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import { useShortcutSettings } from "../../../../packages/app/src/host/shell/shortcuts/use-shortcut-settings";
import { editorShortcut, shortcutGroups } from "./shortcuts";
import styles from "./EditorCommands.module.css";

const NONE: ReadonlySet<string> = new Set();

type DialogName = "palette" | "shortcuts";

// IDE-B6: the list of all tools, with its descriptions, is fetched when it is first opened.
const AllToolsDialog = lazyPart(() => import("./AllTools").then((m) => m.AllToolsDialog));

export default function EditorCommands({ children, omit = NONE }: {
  children: ReactNode | ((trigger: ReactNode, openPalette: () => void) => ReactNode);
  /** Ids of the commands this page has nothing for (a skica has no mentor and no submission); "comment" also takes its shortcut away. */
  omit?: ReadonlySet<string>;
}) {
  const localEditor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const editor = signedOut ? null : localEditor;
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [finding, setFinding] = useState(false);
  const focusOn = useContext(FocusModeState);
  const toast = useStudentToast();
  const toolbar = useRef<HTMLDivElement>(null);
  // Loads the person's shortcut settings and draws again when they change; the key listener reads them on each press.
  const { settings } = useShortcutSettings();
  const paletteKeys = shellShortcutKeys("palette", settings, false);
  // Only whether the sheet is writable: the row wraps the whole toolbar, so following the text drew all of it again
  // after every letter (Daniel 7. 12.). The palette reads the editor when it opens, and no letter reaches the sheet meanwhile.
  const editable = useEditorState({ editor, selector: ({ editor: current }) => current?.isEditable ?? false });

  // Ctrl+F and the toolbar's "Traži" (ED-34): open the row, or move into it when it is already open.
  // Merged into the one top bar, the row stands under it (BelowBar), outside the toolbar's own parent.
  const belowBar = useContext(BelowBarTarget);
  // The target may attach after the editor. Ctrl+F must use the same
  // current row as the toolbar button when the search is already open.
  const openFind = useCallback(() => {
    setFinding(true);
    (belowBar ?? toolbar.current?.parentElement)?.querySelector<HTMLInputElement>("[data-find-replace] input[type='search']")?.focus();
  }, [belowBar]);

  useEffect(() => {
    if (!editor) return;
    const keyDown = (event: KeyboardEvent) => {
      const action = editorShortcut(event);
      const target = event.target as HTMLElement | null;
      if (!action || (target?.closest?.("dialog") && dialog === null)) return;
      if (action === "toolbar") {
        if (dialog !== null) return;
        event.preventDefault();
        const student = toolbar.current?.querySelector('[data-student-tools] [role="toolbar"]');
        const stop = student?.querySelector<HTMLElement>("[tabindex='0']:enabled");
        const firstVisible = (items: NodeListOf<HTMLElement> | undefined) =>
          items && Array.from(items).find((item) => item.getClientRects().length > 0);
        const studentStop = stop && stop.getClientRects().length > 0 ? stop
          : firstVisible(student?.querySelectorAll<HTMLElement>("button:enabled, select:enabled"));
        (studentStop ?? toolbar.current?.querySelector<HTMLElement>("[data-roving][tabindex='0']:enabled, [data-command-trigger]:enabled"))?.focus();
        return;
      }
      // ED-OGL-3: Alt+M asks for a comment on the selected text, Alt+F switches the focus mode, as the palette does.
      if (action === "comment" || action === "focus") {
        if (dialog !== null || (action === "comment" && (omit.has("comment") || !editor.isEditable || editor.state.selection.empty))) return;
        event.preventDefault();
        if (action === "focus") toggleFocusMode();
        else { requestPanel("comments"); askComment(""); }
        return;
      }
      // Only once there has been a jump; then always, so that one press too many does not leave the page (the browser's own Alt+arrow).
      if (action === "jumpBack" || action === "jumpForward") {
        if (dialog !== null || !(canGoBack(editor) || canGoForward(editor))) return;
        event.preventDefault();
        // An open window covers the text: what is typed in it stays, and the caret does not move behind it.
        if (target?.closest?.('[role="dialog"], dialog')) return;
        (action === "jumpBack" ? goBack : goForward)(editor);
        return;
      }
      if (action === "find") {
        if (dialog !== null) return;
        event.preventDefault();
        openFind();
        return;
      }
      event.preventDefault();
      // ED-03: one list. The host's list takes Ctrl+/ like its button; without a host, the same list here.
      if (action === "shortcuts" && dialog !== "shortcuts" && requestShortcutList()) {
        setDialog(null);
        return;
      }
      setDialog(dialog === action ? null : action);
    };
    document.addEventListener("keydown", keyDown);
    return () => document.removeEventListener("keydown", keyDown);
  }, [editor, dialog, openFind, omit]);

  // STUD-2: the rail (outside this tree) asks for the palette and the shortcut list; the host's list goes first, as on Ctrl+/.
  useDialogRequest("palette", () => setDialog("palette"), !!editor);
  useDialogRequest("shortcuts", () => setDialog(requestShortcutList() ? null : "shortcuts"), !!editor);

  const [findDialog, setFindDialog] = useState(false);
  useDialogRequest("findReplace", () => setFindDialog(true), !!editor);

  const replay = useReplayCommand();
  // ED-SVI-ALATI: the bar's "⋯" opens this window, so what the bar has beyond its buttons stands here too, each in the
  // sample's group and once (bar-entries.ts). It runs after the window has closed and given the focus back.
  const paletteOpen = !!editor && dialog === "palette";
  useEffect(() => {
    if (paletteOpen) document.dispatchEvent(new Event(PALETTE_OPENED));
  }, [paletteOpen]);
  const actions = editor && paletteOpen
    ? withoutHidden(editor, withBarEntries([...paletteActions(editor, () => setDialog(requestShortcutList() ? null : "shortcuts"), () => setFinding(true), focusOn, toast), ...replay.commands], moreEntries(), t.palette)).filter((action) => !omit.has(action.id))
    : [];
  const close = () => setDialog(null);
  const openPalette = () => { if (editor) setDialog("palette"); };
  const closeFind = () => {
    setFinding(false);
    editor?.view.focus();
  };
  const commandTrigger = editor ? <Button tone="quiet" data-command-trigger="" data-tool="commands" aria-haspopup="dialog" aria-keyshortcuts={ariaKeyshortcuts("palette", settings)}
    title={paletteKeys ? `${t.palette} (${paletteKeys})` : t.palette} onClick={openPalette}>{t.palette}</Button> : null;

  return (
    <>
      <div className={styles.row} ref={toolbar} onKeyDown={(event) => {
        // ED-OGL-15: Esc on the lit focus button leaves focus mode and keeps the focus on that button (EditorPanelLayout).
        const onLitFocus = event.target instanceof Element && event.target.closest('[data-tool="focus"][data-focus-on]') !== null;
        if (event.key === "Escape" && !event.defaultPrevented && !onLitFocus) editor?.view.focus();
      }}>
        <div className={styles.tools}><OpenFindContext.Provider value={editor ? openFind : null}>
          {typeof children === "function" ? children(commandTrigger, openPalette) : children}
        </OpenFindContext.Provider></div>
        {typeof children !== "function" ? commandTrigger : null}
      </div>
      {editor && finding ? <BelowBar><div data-find-replace=""><FindRow editor={editor} onClose={closeFind} /></div></BelowBar> : null}
      {editor ? <FindReplaceDialog editor={editor} open={findDialog} onClose={() => setFindDialog(false)} /> : null}
      {replay.link}
      {paletteOpen && <Suspense fallback={null}><AllToolsDialog editor={editor} open={paletteOpen} commands={actions} onClose={close}
        onRun={(id) => actions.find((action) => action.id === id && !action.disabled)?.run?.()} /></Suspense>}
      <ShortcutsDialog open={!!editor && dialog === "shortcuts"} groups={shortcutGroups(editable ?? false, settings)} onClose={close} />
    </>
  );
}
