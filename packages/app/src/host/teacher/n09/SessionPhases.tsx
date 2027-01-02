import { createContext } from "react";
import { PHASES } from "@/client/session-notes";
import { phaseMinutes, type PhaseActivity, type PhaseRange } from "@/client/session-phases";
import { sessionNotesMessages as t } from "./session-notes.messages.hr";

// Supplied by the existing PL-3R03 reader only after the open replay head and all inclusive bounds agree.
export const VerifiedPhaseActivity = createContext<PhaseActivity | null>(null);

export function PhaseSummary({ ranges, total }: { ranges: readonly PhaseRange[]; total: number }) {
  const values = phaseMinutes(ranges, total);
  if (!values) return <p>{t.unavailable}</p>;
  return <details>
    <summary>{t.overview} ({t.minutes(total)})</summary>
    {([...PHASES, "none", "unknown"] as const).map(key => {
      const label = key === "unknown" ? t.unknown : t.phases[key];
      return <p key={key}>
        {label} {t.minutes(values[key])}{" "}
        {total > 0 && <meter aria-label={label} min={0} max={total} value={values[key]} aria-valuetext={t.minutes(values[key])} />}
      </p>;
    })}
  </details>;
}
