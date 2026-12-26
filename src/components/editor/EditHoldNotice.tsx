"use client";

import { ToastRegion } from "@ductura/ui";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { messagesHr as t } from "../../lib/i18n/messages.hr";
import { ISOLATED_EDIT_MS } from "./isolated-edit";
import styles from "./EditHoldNotice.module.css";
import manuscript from "./layout-prefs/StudentManuscript.module.css";

const TEXT = t.editor.editHeld.replace("{n}", String(ISOLATED_EDIT_MS / 1000));
const never = () => () => {};

/**
 * Says why the sheet takes no typing while a special edit waits for the server. It stands over the page, where the
 * workspace's other notices stand, and outside the sheet, whose dark ink it would take on in the dark theme.
 */
export function EditHoldNotice({ held }: { held: boolean }) {
  const [closed, setClosed] = useState(false);
  const mounted = useSyncExternalStore(never, () => true, () => false);
  if (!held && closed) setClosed(false);
  if (!mounted) return null;
  return createPortal(
    <div className={`${manuscript.sampleToast} ${styles.place}`}>
      <ToastRegion toasts={held && !closed ? [{ id: 1, text: TEXT, tone: "neutral" }] : []} onDismiss={() => setClosed(true)}
        label={t.editor.editHeldRegion} closeLabel={t.editor.editHeldClose} />
    </div>, document.body);
}
