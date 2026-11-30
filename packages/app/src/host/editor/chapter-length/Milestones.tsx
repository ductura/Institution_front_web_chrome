"use client";

import { useEffect, useState } from "react";

import { chapterLengthHr as t } from "./messages.hr";
import { readStages, type Stages } from "./milestone-stages";

/** The "Međurokovi" sub-card: the stages the teacher set. The planner's own numbers stay on the device. */
export function MilestonesView({ stages }: { stages: Stages }) {
  const body = stages.kind === "loading" ? <p>{t.milestones.loading}</p>
    : stages.kind === "signedOut" ? <p>{t.milestones.signedOut}</p>
    : stages.kind === "unavailable" ? <p>{t.milestones.unavailable}</p>
    : stages.kind === "empty" ? <p>{t.milestones.empty}</p>
    : (
      <ul>
        {stages.stages.map((s) => (
          <li key={s.id} data-stage={s.past ? "past" : "ahead"}>{s.title}{s.date ? ` · ${s.date}` : ` · ${t.milestones.undated}`}{s.when ? ` · ${s.when}` : ""}</li>
        ))}
      </ul>
    );
  return (
    <section aria-label={t.milestones.title} data-milestones={stages.kind}>
      <h4>{t.milestones.title}</h4>
      <p>{t.milestones.setByTeacher}</p>
      {body}
      <p>{t.milestones.plannerPrivate}</p>
    </section>
  );
}

export function Milestones({ documentId, read = readStages }: { documentId: string; read?: (documentId: string) => Promise<Stages> }) {
  const [stages, setStages] = useState<Stages>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    setStages({ kind: "loading" });
    void read(documentId).then((s) => { if (live) setStages(s); }, () => { if (live) setStages({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [documentId, read]);
  return <MilestonesView stages={stages} />;
}
