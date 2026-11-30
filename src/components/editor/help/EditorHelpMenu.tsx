"use client";

import { EditorOnboarding, editorOnboardingMessages } from "@ductura/ui";
import { useRef, useState } from "react";

import { useEditorOnboarding } from "../../../../packages/app/src/host/student/onboarding/useEditorOnboarding";
import { editorHelpHr } from "../../../lib/i18n/messages.hr";
import ToolbarMenu, { type MenuItem } from "../ToolbarMenu";
import styles from "./EditorHelp.module.css";
import type { EditorHelpView } from "./EditorHelp";

const views = {
  writing: editorHelpHr.writing,
  firstSentence: editorHelpHr.firstSentence,
  recorded: editorHelpHr.recorded,
};
const items: MenuItem[] = Object.entries(views).map(([key, label]) => ({ key, label, checked: false, role: "menuitem" }));

export function EditorHelpMenu({ onSelect }: { onSelect: (view: EditorHelpView) => void }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const onboarding = useEditorOnboarding();
  const t = editorOnboardingMessages[onboarding.locale];
  const guide = { key: "onboarding", label: t.title, checked: false, role: "menuitem" } as const;
  return <>
    <div ref={menu} data-tool="help" title={t.help}>
      <ToolbarMenu label={t.help} menuLabel={t.help} items={[guide, ...items]} roving="editor-help" tabIndex={0}
        open={open} onOpenChange={setOpen} onSelect={(key) => {
          if (key === "onboarding") onboarding.openFromHelp();
          else if (Object.hasOwn(views, key)) onSelect(key as EditorHelpView);
          return "close-return";
        }} />
    </div>
    {/* ED-PROTO-JEDNAKO (P3): as in the prototype, the guide is a dialog on a scrim, centred near the top of the page (#dlg), not a
        card that hangs under the toolbar and covers the right panel. It is a region like before; Esc closes it. A guide that
        came by itself to a student already writing stays that card beside the sheet, so no scrim lies over the focused text. */}
    {/* EDF-2 (P3): a first visit gets only a short notice, without the scrim; "Pokaži vodič" opens the guide as Pomoć does. */}
    <div className={onboarding.mode === "help" ? `${styles.guideAnchor} ${styles.guideOpen}` : styles.guideAnchor} data-guide="">
      <EditorOnboarding locale={onboarding.locale} mode={onboarding.mode} onExpand={onboarding.openFromHelp} onClose={(how) => {
        onboarding.close(how);
        menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }} />
    </div>
  </>;
}
