"use client";

import { useEffect, useState } from "react";

import { loadVersions, type N11Port, type N11Version } from "../../../../n11/model";
import { PredajaCard } from "../o-predaji";
import { revisionHref, versionRows } from "../o-predaji/model";

/** The card at the top of the right column: status, date and the timeline of the sent versions (P3, from the N-11 port). */
export default function PredajaRail({ port, documentId, when, late, compareHref }: {
  readonly port: N11Port; readonly documentId: string; readonly when: string | null; readonly late: boolean; readonly compareHref: string;
}) {
  const [versions, setVersions] = useState<readonly N11Version[]>([]);
  useEffect(() => {
    let active = true;
    void loadVersions(port, documentId).then((read) => { if (active && read.kind === "ready") setVersions(read.versions); });
    return () => { active = false; };
  }, [port, documentId]);
  return <PredajaCard rows={versionRows(versions)} when={when} late={late} hrefFor={(r) => revisionHref(compareHref, r.revision)} />;
}
