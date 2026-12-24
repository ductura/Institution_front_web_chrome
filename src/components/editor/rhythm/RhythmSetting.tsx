"use client";

import { useEffect, useState } from "react";

import type { RhythmPort, RhythmSettingAnswer, RhythmSettingState } from "../../../client/input-rhythm";
import { inputRhythmHr as t } from "../../../lib/i18n/messages.hr";

/** The faculty's calendar day: a change at 00:30 in Zagreb is that day, not the UTC one before. */
const DAY = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric" });

/** "Zadnja promjena: nastavnik Ana Anić, 23. 11. 2026." from the answer, or null when the default holds. */
export function setByText(state: RhythmSettingState): string | null {
  if (state.changedBy === null) return null;
  const who = state.changedBy.name === null ? t.roles[state.changedBy.role] : `${t.roles[state.changedBy.role]} ${state.changedBy.name}`;
  const at = state.changedAt === null ? null : new Date(state.changedAt);
  const date = at === null || Number.isNaN(at.getTime()) ? null : DAY.format(at).replace(/\.$/, "");
  return t.setBy.replace("{who}", date === null ? who : `${who}, ${date}`);
}

/** Whose setting it is: the faculty's stands above the course and the assignment (D-338). */
export function levelText(state: RhythmSettingState): string {
  if (state.offByFaculty) return t.offByFaculty;
  return [state.level === null ? t.levels.unknown : t.levels[state.level], setByText(state)].filter(Boolean).join(" ");
}

/**
 * "Bilježi ritam tipkanja" in the dialog "Što Ductura bilježi dok pišeš" (PIL-P1-RITAM-PREKIDAC).
 * The state is the server's setting of the work; a teacher changes it per course or per assignment
 * (Daniel 22. and 23. 11. 2026.) and the faculty may switch it off for all (D-338), so the student
 * sees it with its level and who set it, and no switch. Nor may the student delete what was recorded: the rhythm goes with the work, the
 * teacher and the faculty decide (Daniel 24. 12. 2026.); the text says where to ask for one's data to be
 * deleted. An ended session is said as such, without leaving the page (unsaved writing stays where it is).
 */
export function RhythmSetting({ port, documentId }: { port: RhythmPort; documentId: string }) {
  const [answer, setAnswer] = useState<RhythmSettingAnswer | "loading">("loading");
  useEffect(() => {
    let alive = true;
    setAnswer("loading");
    void port.setting(documentId).then(
      (next) => { if (alive) setAnswer(next); },
      () => { if (alive) setAnswer({ kind: "unavailable" }); },
    );
    return () => { alive = false; };
  }, [port, documentId]);
  if (answer === "loading") return null;
  if (answer.kind === "signedOut") return <p role="alert" data-testid="rhythm-setting-signed-out">{t.signedOut}</p>;
  const state = answer.kind === "ready" ? answer.state : null;
  return (
    <div data-testid="rhythm-setting">
      {state === null ? <p data-testid="rhythm-setting-unknown">{t.unknown}</p> : <>
        <p data-testid="rhythm-setting-state">{state.enabled ? t.on : t.off}</p>
        <p data-testid="rhythm-setting-level">{levelText(state)}</p>
      </>}
      <p>{t.whoDecides}</p>
      <p data-testid="rhythm-kept">{t.kept}</p>
    </div>
  );
}
