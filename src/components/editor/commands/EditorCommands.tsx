"use client";

import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useEditorState } from "@tiptap/react";
import { Button, ShortcutsDialog } from "@ductura/ui";

import { toggleFocusMode } from "../layout-prefs/focus-mode";
import { requestPanel } from "../layout-prefs/open-panel";
import { askComment } from "../../../../packages/app/src/host/editor/comments/ask-comment";
import { useLocalEditor, useLocalSignedOut } from "../LocalDocument";
import { FindRow } from "../find/FindRow";
import { FindReplaceDialog } from "../find-replace/FindReplaceDialog";
import { BelowBar, BelowBarTarget } from "../layout-prefs/below-bar";
import { AllToolsDialog } from "./AllTools";
import { OpenFindContext } from "./open-find";
import { editorCommandsHr as t } from "./messages.hr";
import { paletteActions } from "./palette";
import { moreEntries } from "../../../../packages/app/src/host/editor/toolbar/more-entries";
import { useDialogRequest } from "./dialog-request";
import { requestShortcutList } from "./shortcut-definitions";
import { ariaKeyshortcuts, shellShortcutKeys } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import { useShortcutSettings } from "../../../../packages/app/src/host/shell/shortcuts/use-shortcut-settings";
import { editorShortcut, shortcutGroups } from "./shortcuts";
import styles from "./EditorCommands.module.css";

type DialogName = "palette" | "shortcuts";

export default function EditorCommands({ children }: { children: ReactNode | ((trigger: ReactNode, openPalette: () => void) => ReactNode) }) {
  const localEditor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const editor = signedOut ? null : localEditor;
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [finding, setFinding] = useState(false);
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
        if (dialog !== null || (action === "comment" && (!editor.isEditable || editor.state.selection.empty))) return;
        event.preventDefault();
        if (action === "focus") toggleFocusMode();
        else { requestPanel("comments"); askComment(""); }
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
  }, [editor, dialog, openFind]);

  // STUD-2: the rail (outside this tree) asks for the palette and the shortcut list; the host's list goes first, as on Ctrl+/.
  useDialogRequest("palette", () => setDialog("palette"), !!editor);
  useDialogRequest("shortcuts", () => setDialog(requestShortcutList() ? null : "shortcuts"), !!editor);

  const [findDialog, setFindDialog] = useState(false);
  useDialogRequest("findReplace", () => setFindDialog(true), !!editor);

  const own = editor && dialog === "palette" ? paletteActions(editor, () => setDialog(requestShortcutList() ? null : "shortcuts"), () => setFinding(true)) : [];
  // ED-SVI-ALATI: the bar's "⋯" opens this window, so what its Više listed stands here as one group (a name the palette
  // already runs is not repeated, and one the palette lists as unavailable gives way to the bar's working tool of that
  // name). It runs after the window has closed and given the focus back, as Više's entries did.
  const named = (label: string) => label.toLocaleLowerCase("hr");
  const bar = dialog === "palette" ? moreEntries() : [];
  const barRuns = new Set(bar.filter((entry) => !entry.disabled).map((entry) => named(entry.label)));
  const shown = own.filter((action) => !(action.disabled && barRuns.has(named(action.label))));
  const runnable = new Set([named(t.palette), ...shown.filter((action) => !action.disabled).map((action) => named(action.label))]);
  const actions = dialog === "palette" ? [...shown, ...bar.filter((entry) => !runnable.has(named(entry.label))).map((entry) => ({
    id: `bar:${entry.id}`, label: entry.label, hint: entry.hint, disabled: entry.disabled, group: t.allTools.bar,
    run: () => { setTimeout(entry.run, 0); },
  }))] : [];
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
      <AllToolsDialog open={!!editor && dialog === "palette"} commands={actions} onClose={close}
        onRun={(id) => actions.find((action) => action.id === id && !action.disabled)?.run?.()} />
      <ShortcutsDialog open={!!editor && dialog === "shortcuts"} groups={shortcutGroups(editable ?? false, settings)} onClose={close} />
    </>
  );
}
