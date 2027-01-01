"use client";

import { useEffect, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { institutionStyleOf, type InstitutionStyleRead } from "../../editor/citation-styles/use-institution-style";
import { unknownPrint } from "../../shared/print-versions";
import { readTeacherSubmissionStyle } from "../../shared/submission-styles";

const FAILED: InstitutionStyleRead = { kind: "error" };

/** The style read, marked when the submission's print version is one this web does not know. */
export type SubmissionStyleRead = InstitutionStyleRead & { readonly newerPrint?: true };

/**
 * The style of this submission, or null while it is read. It is bound to the submission, never to its round; the page
 * changes to another submission without a new mount.
 */
export function useSubmissionStyle(documentId: string, submissionId: string | undefined): SubmissionStyleRead | null {
  const [style, setStyle] = useState<{ readonly of: string; readonly read: SubmissionStyleRead } | null>(null);
  useEffect(() => {
    if (submissionId === undefined) return;
    let live = true;
    void readTeacherSubmissionStyle(createApi(), documentId, submissionId).then((read) => {
      if (!live) return;
      if (read.kind === "signedOut") { goToSignIn(window.location.pathname); return; }
      const known = read.kind === "ready" ? institutionStyleOf(read.citationStyle) : FAILED;
      // A style this app does not know is a failed read, as in the earlier rounds.
      const shown = known.kind === "fallback" ? FAILED : known;
      setStyle({ of: submissionId, read: unknownPrint(read) ? { ...shown, newerPrint: true } : shown });
    });
    return () => { live = false; };
  }, [documentId, submissionId]);
  if (submissionId === undefined) return FAILED;
  return style !== null && style.of === submissionId ? style.read : null;
}
