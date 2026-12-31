"use client";

// FAK-4: shown only while the server does not confirm the style of the faculty. The choice changes what this device
// shows; it is not sent, so the exported files keep the server's own style.
import { useId } from "react";

import { SERVER_STYLE_IDS, styleNameOf, FOOTNOTE_STYLE_ID, type StyleId } from "./catalog";
import { citationStyleText as t } from "./messages.hr";
import { chooseDisplayStyle } from "./use-institution-style";

export function StyleChoice({ assignmentId, value }: { assignmentId: string; value: string }) {
  const id = useId();
  return <p>
    <label htmlFor={id}>{t.choose}</label>{" "}
    <select id={id} value={value} onChange={(e) => chooseDisplayStyle(assignmentId, e.target.value)}>
      {value === "" ? <option value="" disabled>—</option> : null}
      {SERVER_STYLE_IDS.map((s) => <option key={s} value={s}>{s === FOOTNOTE_STYLE_ID ? t.footnoteName : styleNameOf(s as StyleId)}</option>)}
    </select>
    <br /><small>{t.chooseNote}</small>
  </p>;
}
