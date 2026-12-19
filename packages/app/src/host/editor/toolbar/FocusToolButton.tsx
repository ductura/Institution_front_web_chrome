"use client";

import { useContext } from "react";
import { Button } from "@ductura/ui";

import { FocusModeState, requestFocusMode } from "@/components/editor/layout-prefs/focus-mode";
import { toolbarBehaviourHr as t } from "./messages.hr";

/**
 * ED-OGL-15: the tool row's focus button. It reads the layout's state where it is drawn, so one button turns
 * focus mode on and off, as the sample's Maximize / Minimize does (workspace.js:99, app.js:23).
 */
export function FocusToolButton() {
  const on = useContext(FocusModeState);
  return <Button tone="quiet" data-tool="focus" data-focus-on={on ? "" : undefined} title={on ? t.barFocusExitTip : t.barFocusTip}
    aria-keyshortcuts={on ? "Escape Control+Period Meta+Period" : "Control+Period Meta+Period"}
    aria-label={on ? t.barFocusExit : t.barFocus} onClick={() => requestFocusMode()}>{on ? t.barFocusExit : t.barFocus}</Button>;
}
