"use client";

/**
 * ED-OGL-6 §12: the sample editor's "Spremanje" dialog (public/ogledni-rad/app.js `saveState`), literally: the narrow #modal,
 * one block for the state (no card), then `rows('history export visibility')`. The state is the status bar's level (display only);
 * opening the dialog saves nothing and records nothing. A row is shown only while its target is on the page (no dead rows).
 */
import { createPortal } from "react-dom";

import { requestWorkHistory, workHistoryOffered } from "../commands/work-history-event";
import { setMentorView } from "../experience/mentor-view";
import { OglLead, OglRow } from "../../../../packages/app/src/host/editor/ogl-naredbe-b/OglRow";
import { OglModal } from "../ogl-modal/OglModal";
import { askPrintPreview, printPreviewOffered } from "../print-export/print-event";
import { saveStateBox, saveStateHr as t, saveStateRows } from "./save-state-view";
import type { SaveStateShown } from "./save-state-store";

/** The top bar's "Mentor" switch (ED-MENTOR-POGLED): the mentor's view on this same page, offered while it can be used. */
export const MENTOR_SWITCH = "button[data-mentor-switch][aria-pressed]:not(:disabled)";

function mentorSwitchShown(): boolean {
  return typeof document !== "undefined" && document.querySelector(MENTOR_SWITCH) !== null;
}

export function SaveStateDialog({ shown, onClose }: { shown: SaveStateShown; onClose: () => void }) {
  const box = saveStateBox(shown.level, shown.blocked);
  const rows = saveStateRows({ history: workHistoryOffered(), export: printPreviewOffered(), visibility: mentorSwitchShown() });
  const go = (act: () => unknown) => () => { onClose(); act(); };
  const dialog = (
    <OglModal title={t.title} onClose={onClose}>
      {box === null ? null : <OglLead title={box.title}>{box.body}</OglLead>}
      {rows.includes("history") ? <OglRow icon="History" title={t.rows.history} onClick={go(() => requestWorkHistory())} /> : null}
      {rows.includes("export") ? <OglRow icon="FileDown" title={t.rows.export} onClick={go(() => askPrintPreview())} /> : null}
      {rows.includes("visibility") ? <OglRow icon="Eye" title={t.rows.visibility} onClick={go(() => setMentorView(true))} /> : null}
    </OglModal>
  );
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}
