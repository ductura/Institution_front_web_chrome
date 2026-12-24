"use client";

// The paper of the replay in the font, size and line spacing of the assignment's own format rules. The rules are read where the
// app already has them, for the student's submitted work; with none read the page is Times New Roman 12 pt at 1.5 lines and says nothing.
import { useEffect, useState } from "react";

import { readFormatRules } from "../../editor/format-check/format-rules-port";
import { fontOf } from "../../editor/paged/paged";

export type PaperFormat = { font: string; size: string; line: number };

/** Null unless all three are known: a half of the rules would be a page no faculty asked for. */
export function paperFormatOf(rules: { font: string | null; size: number | null; spacing: number | null }): PaperFormat | null {
  if (rules.font === null || rules.size === null || rules.spacing === null) return null;
  const font = fontOf(rules.font);
  // The rule is in points; the root size keeps the reader's own browser setting.
  return { font: font.stack, size: `${rules.size / 12}rem`, line: Math.round(rules.spacing * font.single * 1000) / 1000 };
}

export function usePaperFormat(assignmentId: string | undefined): PaperFormat | null {
  const [format, setFormat] = useState<PaperFormat | null>(null);
  useEffect(() => {
    setFormat(null);
    if (assignmentId === undefined) return;
    let live = true;
    void readFormatRules(assignmentId).then((read) => { if (live && read.kind === "ready") setFormat(paperFormatOf(read.rules)); });
    return () => { live = false; };
  }, [assignmentId]);
  return format;
}