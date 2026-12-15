import { useEffect, useMemo, useState } from "react";

import type { PageFormat } from "@/components/editor/pages/page-format";
import { readFormatRules } from "../format-check/format-rules-port";
import { DEFAULT_PROFILE_ID, profileById, type RuleProfile } from "../rules/profiles";
import { facultyPageFormat, pageFormatOf } from "./page-format-of";

/** Load the assignment's page rules even if the student never opens Zahtjevi rada.
 * A fresh request key also protects a quick switch from A to B and back to A. */
export function useWorkPageFormat(assignmentId: string | undefined, workProfile: RuleProfile | null | undefined): PageFormat {
  const fallback = useMemo(() => pageFormatOf(workProfile ?? profileById(DEFAULT_PROFILE_ID)), [workProfile]);
  const request = useMemo(() => assignmentId ? { assignmentId } : null, [assignmentId]);
  const [result, setResult] = useState<{ request: { assignmentId: string }; format: PageFormat | null } | null>(null);
  useEffect(() => {
    if (!request) return;
    let active = true;
    void readFormatRules(request.assignmentId).then(
      (read) => { if (active) setResult({ request, format: facultyPageFormat(read) }); },
      () => { if (active) setResult(null); },
    );
    return () => { active = false; };
  }, [request]);
  return result && result.request === request ? result.format ?? fallback : fallback;
}
