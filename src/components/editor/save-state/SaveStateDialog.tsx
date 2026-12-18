"use client";

/**
 * ED-OGL-6 §12: the sample editor's "Spremanje" dialog (public/ogledni-rad/app.js `saveState`), literally: the narrow #modal,
 * one infoBox for the state, then `rows('history export visibility')`. The state is the status bar's level (display only);
 * opening the dialog saves nothing and records nothing. A row is shown only while its target is on the page (no dead rows).
 */
import { Dialog } from "@ductura/ui";
import { createPortal } from "react-dom";

import { requestWorkHistory, workHistoryOffered } from "../commands/work-history-event";
import { OglEntry, OglInfoBox, OglScope } from "../ogl-dialog/parts";
import { askPrintPreview, printPreviewOffered } from "../print-export/print-event";
import { saveStateBox, saveStateHr as t, saveStateRows } from "./save-state-view";
import type { SaveStateShown } from "./save-state-store";

/** The shell's own "Kako vidi nastavnik" link (the top bar's Mentor button leads through it too). */
export const TEACHER_VIEW_LINK = '[data-shell-mode="write"] a[aria-label="Kako vidi nastavnik"]';

function teacherViewLink(): HTMLAnchorElement | null {
  return typeof document === "undefined" ? null : document.querySelector<HTMLAnchorElement>(TEACHER_VIEW_LINK);
}

export function SaveStateDialog({ shown, onClose }: { shown: SaveStateShown; onClose: () => void }) {
  const box = saveStateBox(shown.level, shown.blocked);
  const rows = saveStateRows({ history: workHistoryOffered(), export: printPreviewOffered(), visibility: teacherViewLink() !== null });
  const go = (act: () => unknown) => () => { onClose(); act(); };
  const dialog = (
    <Dialog open sheet title={t.title} onClose={onClose}>
      <OglScope />
      {box === null ? null : <OglInfoBox title={box.title}>{box.body}</OglInfoBox>}
      {rows.includes("history") ? <OglEntry icon="History" title={t.rows.history} onClick={go(() => requestWorkHistory())} /> : null}
      {rows.includes("export") ? <OglEntry icon="FileDown" title={t.rows.export} onClick={go(() => askPrintPreview())} /> : null}
      {rows.includes("visibility") ? <OglEntry icon="Eye" title={t.rows.visibility} onClick={go(() => teacherViewLink()?.click())} /> : null}
    </Dialog>
  );
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}
