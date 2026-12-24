"use client";

import { Button, Dialog, Notice } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { facultySettingsMessages } from "../faculty-settings/messages.hr";
import type { Part } from "../faculty-settings/read";
import { PlainFailed, PlainSection } from "../Plain";
import { RowAction } from "../RowAction";
import { ActionRow } from "../ToolRow";
import { rhythmUnitsHr as t } from "./messages.hr";
import { readRhythmUnits, saveRhythmUnit, type RhythmUnit } from "./port";

const nameOf = (unit: RhythmUnit): string => unit.name ?? t.rest;

/**
 * D-338: the administrator switches the recording of the rhythm of typing off or on for one faculty. A change goes out
 * only after the dialog's confirmation, and the rows show what the server answers to the read that follows it.
 */
export function RhythmUnits() {
  const { base } = useHost();
  const { date } = useRegion("hr");
  const [part, setPart] = useState<Part<readonly RhythmUnit[]> | null>(null);
  const [asked, setAsked] = useState<RhythmUnit | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | null>(null);
  // Held from the click until the read that follows has finished, so two changes never overlap.
  const busy = useRef(false);

  const load = useCallback(() => {
    setPart(null);
    void readRhythmUnits().then(setPart);
  }, []);
  useEffect(load, [load]);
  const signIn = useCallback(() => goToSignIn(appHref(base, "/ustanova/postavke-fakulteta")), [base]);
  useEffect(() => { if (part?.kind === "signedOut") signIn(); }, [part, signIn]);

  const attempt = async (unit: RhythmUnit) => {
    const enabled = !unit.enabled;
    const outcome = await saveRhythmUnit(unit.unitId, enabled);
    if (outcome === "signedOut") return signIn();
    if (outcome === "denied") return setProblem(facultySettingsMessages.denied);
    if (outcome === "invalid") return setProblem(t.invalid);
    // Saved, or the answer was lost after the server applied it: the read says what holds, and who set it.
    const again = await readRhythmUnits();
    const now = again.kind === "ready" ? again.value.find((row) => row.unitId === unit.unitId) : undefined;
    if (again.kind === "ready" && now !== undefined) setPart(again);
    if (outcome === "saved" || now?.enabled === enabled) {
      if (now === undefined) load();
      setAsked(null);
      setDone((enabled ? t.savedOn : t.savedOff)(nameOf(unit)));
    } else setProblem(now === undefined ? t.unconfirmed : t.failed);
  };
  const run = async (unit: RhythmUnit) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(undefined);
    try {
      await attempt(unit);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  if (part === null) return <PlainSection title={t.title} busy><p role="status">{facultySettingsMessages.loading}</p></PlainSection>;
  if (part.kind !== "ready") {
    return part.kind === "unavailable"
      ? <PlainFailed title={t.title} message={facultySettingsMessages.unavailable} retry={load} retryLabel={facultySettingsMessages.retry} />
      : <PlainSection title={t.title}><p role="alert">{facultySettingsMessages[part.kind]}</p></PlainSection>;
  }
  return (
    <PlainSection title={t.title}>
      <p>{t.lead}</p>
      {done !== null && <Notice tone="info"><span role="status">{done}</span></Notice>}
      <div>
        {part.value.map((unit) => (
          <ActionRow key={unit.unitId ?? ""} label={nameOf(unit)} heading={nameOf(unit)}
            note={<>
              {unit.unitId === null && <p>{t.restNote}</p>}
              <p>{unit.enabled ? t.on : t.off} {unit.changedAt === null ? t.neverChanged : t.changed(date(unit.changedAt), unit.changedByName)}</p>
            </>}
            action={(
              <RowAction opens aria-label={(unit.enabled ? t.turnOffFor : t.turnOnFor)(nameOf(unit))}
                onClick={() => { setDone(null); setProblem(undefined); setAsked(unit); }}>{unit.enabled ? t.turnOff : t.turnOn}</RowAction>
            )} />
        ))}
      </div>
      <Dialog open={asked !== null} title={asked === null ? t.title : t.dialogTitle(nameOf(asked))} dismissible={!saving} error={problem}
        onClose={() => setAsked(null)}
        actions={<>
          <Button tone="secondary" onClick={() => { if (!saving) setAsked(null); }} aria-disabled={saving || undefined}>{t.cancel}</Button>
          <Button busy={saving} onClick={() => { if (asked !== null) void run(asked); }}>{saving ? t.saving : asked?.enabled === false ? t.confirmOn : t.confirmOff}</Button>
        </>}>
        <p>{asked?.enabled === false ? t.dialogOn : t.dialogOff}</p>
      </Dialog>
    </PlainSection>
  );
}
