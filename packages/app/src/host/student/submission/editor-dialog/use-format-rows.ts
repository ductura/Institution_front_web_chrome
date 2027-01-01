"use client";

// 5-M20: reads the assignment's form rules for the very work the window would send, so the rows and the
// submission speak of the same revision. Reading the work again reads the rules again.
import { useEffect, useMemo, useState } from "react";

import { readFormatCheck, type FormatRead } from "../../../editor/format-check/FormatCheck";
import type { ReadRules } from "../../../editor/format-check/format-rules-port";
import type { WorkRead } from "../work-read";
import { formatRows, type FormatRows } from "./format-rows";

export function useFormatRows(assignmentId: string, work: WorkRead, readRules?: ReadRules): FormatRows {
  const [found, setFound] = useState<{ readonly work: WorkRead; readonly read: FormatRead } | null>(null);
  useEffect(() => {
    if (work.kind !== "ready") return;
    let live = true;
    void readFormatCheck(assignmentId, async () => work, readRules).then((read) => { if (live) setFound({ work, read }); });
    return () => { live = false; };
  }, [assignmentId, work, readRules]);
  // An answer for an earlier work is never shown for this one.
  const read = work.kind !== "ready" ? null : found?.work === work ? found.read : { kind: "loading" as const };
  return useMemo(() => formatRows(read), [read]);
}
