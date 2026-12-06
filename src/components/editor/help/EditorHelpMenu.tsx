"use client";

import { EditorOnboarding, editorOnboardingMessages } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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
const OPEN_GUIDE = "ductura:open-editor-guide";

export function requestEditorGuide() {
  document.querySelector("[data-student-tools]")?.dispatchEvent(new Event(OPEN_GUIDE));
}

export function EditorHelpMenu({ onSelect, guideTarget }: { onSelect: (view: EditorHelpView) => void; guideTarget?: HTMLElement | null }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const onboarding = useEditorOnboarding();
  useEffect(() => {
    const toolbar = menu.current?.closest("[data-student-tools]");
    if (!toolbar) return;
    toolbar.addEventListener(OPEN_GUIDE, onboarding.openFromHelp);
    return () => toolbar.removeEventListener(OPEN_GUIDE, onboarding.openFromHelp);
  }, [onboarding.openFromHelp]);
  const t = editorOnboardingMessages[onboarding.locale];
  const guide = { key: "onboarding", label: t.title, checked: false, role: "menuitem" } as const;
  // Prototype nf2.js afterBoot: the first open of a work shows the guide itself as a dialog after 700 ms. A student who
  // is already writing (onboarding.beside) keeps the short notice beside the sheet, so the guide never takes their keyboard.
  const modal = onboarding.mode === "help" || (onboarding.mode === "automatic" && !onboarding.beside);
  const guidePanel = (
    <div className={modal ? `${styles.guideAnchor} ${styles.guideOpen}` : styles.guideAnchor} data-guide="">
      <EditorOnboarding locale={onboarding.locale} mode={modal && onboarding.mode !== null ? "help" : onboarding.mode} onExpand={onboarding.openFromHelp} onClose={(how) => {
        onboarding.close(how);
        const trigger = menu.current?.querySelector<HTMLButtonElement>("button");
        if (trigger?.getClientRects().length) trigger.focus();
        else {
          // The help menu may sit in "⋯" or under Prikaz, and the prototype look hides the Prikaz button: the first visible one.
          const tools = menu.current?.closest("[data-student-tools]");
          const order = menu.current?.closest("[popover]") ? ['[data-toolbar-action="more"]', '[data-tool="view"]'] : ['[data-tool="view"]', '[data-toolbar-action="more"]'];
          const fallback = order.map((selector) => tools?.querySelector<HTMLButtonElement>(selector)).find((button) => button?.getClientRects().length);
          fallback?.focus();
        }
      }} />
    </div>
  );
  return <>
    <div ref={menu} data-tool="help" title={t.help}>
      <ToolbarMenu label={t.help} menuLabel={t.help} items={[guide, ...items]} roving="editor-help" tabIndex={0}
        open={open} onOpenChange={setOpen} onSelect={(key) => {
          if (key === "onboarding") onboarding.openFromHelp();
          else if (Object.hasOwn(views, key)) onSelect(key as EditorHelpView);
          return "close-return";
        }} />
    </div>
    {/* Prototype #dlg: the guide as a dialog dims the whole page, the top bar too, so it leaves the toolbar's stacking context. */}
    {modal && typeof document !== "undefined" ? createPortal(guidePanel, document.body) : guideTarget ? createPortal(guidePanel, guideTarget) : guidePanel}
  </>;
}
