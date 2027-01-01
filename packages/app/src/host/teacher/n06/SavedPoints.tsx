"use client";

// PL-E28: the saved points of a work, named and dated as the student's own history lists them
// (historyRows over work.versions.get, the same list for the owner and the teacher). Name and time only:
// a row opens nothing.
import { useEffect, useState } from "react";

import { goToSignIn } from "@/client/api";
import { readTimeMachineVersions, type VersionsResult } from "@/client/time-machine";

import { historyRows } from "../../editor/work-history/work-history";
import { workHistoryHr } from "../../editor/work-history/messages.hr";
import { useRegion } from "../../settings/region/use-region";
import { Icon } from "./StudioIcons";
import s from "./review-dialogs.module.css";

export function SavedPoints({ documentId }: { documentId: string }) {
  const region = useRegion("hr").region;
  const [read, setRead] = useState<VersionsResult | null>(null);
  useEffect(() => {
    let live = true;
    void readTimeMachineVersions(documentId).catch((): VersionsResult => ({ kind: "unavailable" })).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(window.location.pathname);
      setRead(result);
    });
    return () => { live = false; };
  }, [documentId]);

  if (read === null || read.kind === "signedOut") return null;
  if (read.kind !== "ready") return <p role="status" className={s.hint}>Kopije rada trenutačno nije moguće dohvatiti.</p>;
  const points = historyRows(read.versions, read.more ?? false, region).filter((row) => row.kind === "checkpoint");
  if (points.length === 0) return null;
  return <section data-saved-points="">
    <h3 className={s.historyTitle}>{workHistoryHr.copiesTitle}</h3>
    {points.map((point) => <div className={s.versionRow} key={point.revision}>
      <Icon name="file" size={18} /><span>{point.name}<small>{point.day}</small></span>
    </div>)}
    {read.more && <p className={s.hint}>{workHistoryHr.more}</p>}
  </section>;
}
