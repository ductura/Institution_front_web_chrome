import { useEffect, useMemo, useState } from "react";

import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { DEFAULT_PROFILE_ID, profileById, type RuleProfile } from "../rules/profiles";
import { useRulesVersion } from "../rules/work-rules/rules-changed";
import { facultyPageFormat, pageFormatOf } from "./page-format-of";

/** Load the assignment's page rules even if the student never opens Zahtjevi rada.
 * A fresh request key also protects a quick switch from A to B and back to A. */
export function useWorkPageFormat(assignmentId: string | undefined, workProfile: RuleProfile | null | undefined) {
  const fallback = useMemo(() => pageFormatOf(workProfile ?? profileById(DEFAULT_PROFILE_ID)), [workProfile]);
  const request = useMemo(() => assignmentId ? { assignmentId } : null, [assignmentId]);
  const version = useRulesVersion();
  const [result, setResult] = useState<{ request: { assignmentId: string }; read: RulesRead; format: ReturnType<typeof facultyPageFormat> } | null>(null);
  useEffect(() => {
    if (!request) return;
    let active = true;
    void readFormatRules(request.assignmentId).then(
      (read) => { if (active) setResult({ request, read, format: facultyPageFormat(read) }); },
      () => { if (active) setResult({ request, read: { kind: "unavailable" }, format: null }); },
    );
    return () => { active = false; };
  }, [request, version]);
  const current = result?.request === request ? result : null;
  return { format: current?.format ?? fallback, read: current?.read ?? null };
}
