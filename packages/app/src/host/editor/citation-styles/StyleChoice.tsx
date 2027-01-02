"use client";

// ED-POB-107: the citation style menu of the work. A confirmed style is the only one offered and is already selected;
// without a confirmed one nothing is selected until the student chooses. The server keeps the choice for the work,
// and the exports print it.
import { useCitationChoices } from "../../shared/use-citation-choices";
import { readOnlyCitationStyle } from "../../shared/read-only-citation-style";
import { useEffect, useId, useState } from "react";

import { SERVER_STYLE_IDS, styleNameOf, FOOTNOTE_STYLE_ID, type StyleId } from "./catalog";
import { citationStyleText as t } from "./messages.hr";
import { chooseAssignmentStyle, type StyleChoiceResult } from "./use-institution-style";

/** The name of the faculty's own style; its data is loaded only when a work has one (ED-FAK-02). */
function useFacultyStyleName(faculty: string | undefined): string | null {
  const [found, setFound] = useState<{ for: string; name: string | null } | null>(null);
  useEffect(() => {
    if (faculty === undefined) return;
    let live = true;
    void import("./faculty-styles").then(({ FACULTY_STYLES }) => {
      if (live) setFound({ for: faculty, name: FACULTY_STYLES.find((s) => `hr:${s.id}` === faculty)?.label ?? null });
    });
    return () => { live = false; };
  }, [faculty]);
  return found !== null && found.for === faculty ? found.name : null;
}

const nameOf = (style: string) => (style === FOOTNOTE_STYLE_ID ? t.footnoteName : styleNameOf(style as StyleId));

export function StyleChoice({ assignmentId, value, confirmed = false, faculty, choose }: {
  assignmentId: string; value: string; confirmed?: boolean; faculty?: string; choose?: typeof chooseAssignmentStyle;
}) {
  const id = useId();
  const [state, setState] = useState<StyleChoiceResult | "saving" | null>(null);
  const facultyName = useFacultyStyleName(confirmed ? faculty : undefined);
  const available = useCitationChoices(confirmed ? null : assignmentId);
  const choices = SERVER_STYLE_IDS.filter((style) => !readOnlyCitationStyle(style, available));
  const pick = (style: string) => {
    if (confirmed || state === "saving" || !choices.some((id) => id === style)) return;
    setState("saving");
    void (choose ? choose(assignmentId, style) : chooseAssignmentStyle(assignmentId, style, available)).then(setState);
  };
  return <p>
    <label htmlFor={id}>{t.choose}</label>{" "}
    <select id={id} aria-describedby={`${id}-n`} value={value} disabled={confirmed || state === "saving"} onChange={(e) => pick(e.target.value)}>
      {value === "" ? <option value="" disabled>—</option> : null}
      {!confirmed && readOnlyCitationStyle(value, available) && <option value={value} disabled>{nameOf(value)}</option>}
      {confirmed
        ? <option value={value}>{facultyName ?? nameOf(value)}</option>
        : choices.map((s) => <option key={s} value={s}>{nameOf(s)}</option>)}
    </select>
    <br /><small id={`${id}-n`}>{!confirmed ? (readOnlyCitationStyle(value, available) ? t.readOnlyNote : t.chooseNote) : facultyName === null ? t.prescribedNote : `${t.prescribedNote} ${t.shownAs(nameOf(value))}`}</small>
    {state === "failed" || state === "closed" ? <><br /><small role="alert">{state === "failed" ? t.chooseFailed : t.chooseClosed}</small></> : null}
  </p>;
}
