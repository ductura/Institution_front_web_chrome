"use client";

// FAK-4: shown only while the server does not confirm the style of the faculty. The server keeps the choice for the
// work, and the exports print it.
import { useId, useState } from "react";

import { SERVER_STYLE_IDS, styleNameOf, FOOTNOTE_STYLE_ID, type StyleId } from "./catalog";
import { citationStyleText as t } from "./messages.hr";
import { chooseAssignmentStyle, type StyleChoiceResult } from "./use-institution-style";

export function StyleChoice({ assignmentId, value, choose = chooseAssignmentStyle }: {
  assignmentId: string; value: string; choose?: typeof chooseAssignmentStyle;
}) {
  const id = useId();
  const [state, setState] = useState<StyleChoiceResult | "saving" | null>(null);
  const pick = (style: string) => {
    setState("saving");
    void choose(assignmentId, style).then(setState);
  };
  return <p>
    <label htmlFor={id}>{t.choose}</label>{" "}
    <select id={id} value={value} disabled={state === "saving"} onChange={(e) => pick(e.target.value)}>
      {value === "" ? <option value="" disabled>—</option> : null}
      {SERVER_STYLE_IDS.map((s) => <option key={s} value={s}>{s === FOOTNOTE_STYLE_ID ? t.footnoteName : styleNameOf(s as StyleId)}</option>)}
    </select>
    <br /><small>{t.chooseNote}</small>
    {state === "failed" || state === "closed" ? <><br /><small role="alert">{state === "failed" ? t.chooseFailed : t.chooseClosed}</small></> : null}
  </p>;
}
