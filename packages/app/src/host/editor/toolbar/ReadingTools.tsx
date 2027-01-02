"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@ductura/ui";

import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { ReadAloudDialog } from "../read-aloud/ReadAloudDialog";
import { FocusToolButton } from "./FocusToolButton";
import { toolbarBehaviourHr as t } from "./messages.hr";
import { readingToolsHr as hr } from "./reading-tools.hr";
import { canStep, zoomPercent } from "./text-size";

/**
 * ED-OGL-15: the tool row of the reading view, as the sample's read row (workspace.js:98, with `!editable()`): the
 * versions of the work, the text size, reading aloud, and then Više (in `trailingTools`) and the focus button. The writing
 * tools are not drawn at all (`READING_OMIT`), so no button here can change the text: each opens a dialog, sets the
 * text size on the screen or reads aloud.
 */
export function ReadingTools({ editor, zoom, onZoom, onZoomTo, trailingTools }: {
  editor: Parameters<typeof ReadAloudDialog>[0]["editor"];
  zoom: number;
  onZoom: (direction: -1 | 1) => void;
  onZoomTo: (percent: number) => void;
  trailingTools?: ReactNode;
}) {
  const [voice, setVoice] = useState(false);
  return (
    <>
      <span data-tool-sep="leading" aria-hidden="true" />
      <Button tone="quiet" data-tool="history" data-reading-tool="" aria-label={hr.history} title={hr.historyTip}
        onClick={() => requestWorkHistory()}><span>{hr.history}</span></Button>
      <span data-tool-sep="" aria-hidden="true" />
      <Button tone="quiet" data-tool="zoom-out" data-reading-tool="" aria-label={hr.smaller} title={hr.smaller}
        disabled={!canStep(zoom, -1)} onClick={() => onZoom(-1)} />
      <Button tone="quiet" data-tool="zoom-reset" data-reading-tool="" aria-label={`${t.textSizeReset} (${zoomPercent(zoom)} %)`} title={t.textSizeReset}
        onClick={() => onZoomTo(100)}><span>{zoomPercent(zoom)} %</span></Button>
      <Button tone="quiet" data-tool="zoom-in" data-reading-tool="" aria-label={hr.larger} title={hr.larger}
        disabled={!canStep(zoom, 1)} onClick={() => onZoom(1)} />
      <Button tone="quiet" data-tool="read" data-reading-tool="" aria-label={hr.readAloud} title={hr.readAloud} aria-haspopup="dialog"
        onClick={() => setVoice(true)} />
      <span data-toolbar-spacer="" aria-hidden="true" />
      <FocusToolButton />
      {trailingTools}
      {voice && <ReadAloudDialog open editor={editor} onClose={() => setVoice(false)} />}
    </>
  );
}

/** Every writing tool of the row (toolbar-model groups and Marker): none is drawn in the reading view. */
export const READING_OMIT: readonly string[] = [
  "undo", "redo", "block", "bold", "italic", "underline", "underlineStyle", "textColor", "textColorLast", "strike", "sub", "sup", "clean", "look", "bulletList", "numberedList", "quote", "marker",
];
