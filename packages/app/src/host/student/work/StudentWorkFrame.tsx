"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@ductura/ui";

import { appHref } from "@/components/shell/nav";
import { EditorPanelLayout } from "@/components/editor/layout-prefs/EditorPanelLayout";
import { requestFocusMode } from "@/components/editor/layout-prefs/focus-mode";
import helpStyles from "@/components/editor/help/EditorHelp.module.css";
import { messagesHr } from "@/lib/i18n/messages.hr";
import type { LeftSections } from "@/components/editor/layout-prefs/LeftPanel";
import type { RightSections } from "@/components/editor/layout-prefs/RightPanel";
import type { StudentByline } from "@/components/editor/layout-prefs/StudentMasthead";
import { EditorToolbarHost } from "../../editor/toolbar/EditorToolbarHost";
import { toolbarBehaviourHr } from "../../editor/toolbar/messages.hr";
import { DEFAULT_PREFS, loadPrefs, savePrefs, type ToolbarPrefs } from "../../editor/toolbar/toolbar-prefs";
import type { ToolbarCommands, ToolbarState } from "../../editor/toolbar/toolbar-model";

const inactive = () => {};
const commands: ToolbarCommands = {
  undo: inactive, redo: inactive, setBlock: inactive, toggleBold: inactive, toggleItalic: inactive,
  toggleUnderline: inactive, toggleBulletList: inactive, toggleNumberedList: inactive, toggleQuote: inactive,
};
const empty: ToolbarState = {
  editable: false, canUndo: false, canRedo: false, block: "paragraph", bold: false, italic: false,
  underline: false, bulletList: false, numberedList: false, quote: false,
};

/** The normal writing frame before a live document exists, or around an immutable submitted document. */
export function StudentWorkFrame({ base, title, byline, header, headerNote, status, leftSections, rightSections, children, toolbarIntro = "write", readOnly = false, tools }: {
  base: string;
  title: string;
  byline: StudentByline;
  header: ReactNode;
  headerNote?: ReactNode;
  status: ReactNode;
  leftSections?: LeftSections;
  rightSections?: RightSections;
  children: ReactNode;
  toolbarIntro?: "write" | "locked";
  readOnly?: boolean;
  /** ED-OGL-1: the whole tools slot, in place of the reduced bar (the full student toolbar of a work not started yet). */
  tools?: ReactNode;
}) {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  useEffect(() => { setPrefs(loadPrefs()); }, []);
  const changePrefs = (next: ToolbarPrefs) => { setPrefs(next); savePrefs(next); };
  return <EditorPanelLayout title={title} header={header} headerNote={headerNote} status={status} toolsInHeader focusInTools readOnly={readOnly}
    tools={tools ?? <div className={helpStyles.toolbar} data-student-tools="">
      <EditorToolbarHost state={empty} commands={commands} label={messagesHr.toolbar.label}
        labels={{ paragraph: messagesHr.toolbar.paragraph, heading1: messagesHr.toolbar.heading1,
          heading2: messagesHr.toolbar.heading2, heading3: messagesHr.toolbar.heading3, quote: messagesHr.toolbar.quote }}
        behaviour={{ prefs, onPrefs: changePrefs, fit: true, foldAlways: true, intro: toolbarIntro }} />
      <span data-toolbar-spacer="" aria-hidden="true" />
      <Button tone="quiet" data-tool="focus" title={toolbarBehaviourHr.barFocusTip} aria-keyshortcuts="Control+Period Meta+Period"
        aria-label={toolbarBehaviourHr.barFocus} onClick={() => requestFocusMode()}>{toolbarBehaviourHr.barFocus}</Button>
    </div>}
    leftSections={{
      workTitle: title, workKind: byline.kind ?? undefined, workAuthor: byline.author,
      faculty: byline.institution ? {
        title: byline.institution, kind: byline.kind ?? undefined, program: byline.course ?? undefined,
        href: appHref(base, "/student/moji-radovi"),
      } : null,
      ...leftSections,
    }} rightSections={rightSections}>
    {children}
  </EditorPanelLayout>;
}
