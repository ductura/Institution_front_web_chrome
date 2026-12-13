"use client";

// PROC-META-WEB (PROC-META-SRV, Ustav v1.13 t. 1, C-14, C-45): the collapsible "Podaci iz datoteke" under one imported version.
// The file's own technical facts, read only when the section is opened, with the fixed note that the file states them and that they
// may be wrong. The student (before sending) and the teacher see the same section (C-4). It is not "Podrijetlo teksta": no
// colour, icon, threshold, percentage or judgement, and no word that judges; a fact the file does not state says so.
import { useRef, useState } from "react";
import { Button, Details } from "@ductura/ui";

import { zagrebWall } from "@/lib/i18n/zagreb";
import { useLocale } from "../../../i18n";
import { readFileFacts, type Call, type FactsRead, type FileFacts } from "./port";
import type { StageVersionsText } from "./messages.hr";

const pad = (n: number) => String(n).padStart(2, "0");
const STATED = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/** A time as the file states it, to the minute. With a zone it is shown on the Zagreb wall clock; without one it is shown as written. */
export function statedMinute(value: string): string {
  const match = STATED.exec(value);
  if (match === null) return value;
  const [, year, month, day, hour, minute, zone] = match;
  if (zone !== undefined) {
    const epoch = Date.parse(value);
    if (Number.isNaN(epoch)) return value;
    const w = zagrebWall(epoch);
    return `${w.day}. ${w.month}. ${w.year}. ${pad(w.hour)}:${pad(w.minute)}`;
  }
  return `${Number(day)}. ${Number(month)}. ${year}. ${hour}:${minute}`;
}

type Row = { readonly key: string; readonly label: string; readonly value: string | null };

/** One row per allowed field, in a fixed order; an absent value stays a row that says the file does not state it. */
export function factRows(facts: FileFacts, t: StageVersionsText["facts"]): Row[] {
  const num = (n: number | null) => (n === null ? null : String(n));
  return [
    { key: "createdAt", label: t.createdAt, value: facts.createdAt === null ? null : statedMinute(facts.createdAt) },
    { key: "modifiedAt", label: t.modifiedAt, value: facts.modifiedAt === null ? null : statedMinute(facts.modifiedAt) },
    { key: "editingMinutes", label: t.editingMinutes, value: facts.editingMinutes === null ? null : t.minutes(facts.editingMinutes) },
    { key: "revisionCount", label: t.revisionCount, value: num(facts.revisionCount) },
    { key: "application", label: t.application, value: facts.application === null ? null : facts.application === "other" ? t.otherApplication : facts.application },
    { key: "applicationVersion", label: t.applicationVersion, value: facts.applicationVersion },
    { key: "trackedChangeCount", label: t.trackedChangeCount, value: num(facts.trackedChangeCount) },
    { key: "rsidCount", label: t.rsidCount, value: num(facts.rsidCount) },
  ];
}

export function FileFactsSection({ call, documentId, versionId, onSessionEnd }: {
  call: Call; documentId: string; versionId: string; onSessionEnd: () => void;
}) {
  const text = useLocale().app.stageVersions;
  const t = text.facts;
  const [read, setRead] = useState<FactsRead | null>(null);
  const [loading, setLoading] = useState(false);
  const running = useRef(false);

  const load = async () => {
    if (running.current) return;
    running.current = true;
    setLoading(true);
    const next = await readFileFacts(call, documentId, versionId);
    running.current = false;
    setLoading(false);
    if (next.kind === "signedOut") { onSessionEnd(); return; }
    setRead(next);
  };
  // Opening reads once; a failed read is repeated only on the button, never by closing and opening again in a loop.
  const toggled = (open: boolean) => { if (open && read === null) void load(); };

  return (
    <Details summary={t.title} data-testid={`file-facts-${versionId}`} onToggle={(event) => toggled(event.currentTarget.open)}>
      <p>{t.note}</p>
      {loading ? <p role="status">{t.loading}</p> : null}
      {read?.kind === "notFound" ? <p>{t.notFound}</p> : null}
      {read?.kind === "unavailable" ? (
        <>
          <p role="alert">{t.unavailable}</p>
          <Button tone="quiet" onClick={() => void load()}>{text.retry}</Button>
        </>
      ) : null}
      {read?.kind === "ready" ? (
        <dl>
          {factRows(read.facts, t).map((row) => (
            <div key={row.key}>
              <dt>{row.label}</dt>
              <dd>{row.value ?? t.notStated}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Details>
  );
}
