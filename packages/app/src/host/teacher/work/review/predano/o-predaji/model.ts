// Pure rules of P3 "O predaji": the submitted versions as rows ("Čitaj" / "Usporedi") and the rail timeline.
// The receipt itself is n07/model.ts receiptView; nothing is written and no network call is made here.
import { formatDateTimeHr } from "@/lib/i18n/hr";

import { submittedVersions, type N11Version } from "../../../../n11/model";

export type VersionRow = {
  readonly revision: number;
  /** "5. 11. 2026. u 21:14", Zagreb time. */
  readonly when: string;
  readonly latest: boolean;
};

/** Submitted versions newest first, one per revision. */
export function versionRows(versions: readonly N11Version[]): readonly VersionRow[] {
  return submittedVersions(versions).map((v, i) => ({ revision: v.revision, when: formatDateTimeHr(v.savedMinute), latest: i === 0 }));
}

/** The timeline of the rail card oldest first (V1, V2, ...). */
export const timeline = (rows: readonly VersionRow[]): readonly VersionRow[] => [...rows].reverse();

/** Query string of the reading or comparison link for one revision (the shell decides what it does with it). */
export const revisionHref = (base: string, revision: number): string => `${base}${base.includes("?") ? "&" : "?"}v=${revision}`;
