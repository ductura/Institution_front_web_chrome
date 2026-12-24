"use client";

import { ActionRow as Buttons, Button, Card, Dialog, Notice } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { facultySettingsMessages } from "../faculty-settings/messages.hr";
import type { Part } from "../faculty-settings/read";
import { RowAction } from "../RowAction";
import { ActionRow } from "../ToolRow";
import { rhythmUnitsHr as t } from "./messages.hr";
import { readRhythmUnits, saveRhythmUnit, type RhythmUnit } from "./port";

const nameOf = (unit: RhythmUnit): string => unit.name ?? t.rest;

/**
 * D-338: the administrator switches the recording of the rhythm of typing off or on for one faculty. A change goes out
 * only after the dialog's confirmation, and the rows show what the server answers to the read that follows it. When that
 * read fails, the row claims no state until it is read again.
 */
export function RhythmUnits() {
  const { base } = useHost();
  const { date } = useRegion("hr");
  const [part, setPart] = useState<Part<readonly RhythmUnit[]> | null>(null);
  const [asked, setAsked] = useState<RhythmUnit | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  /** The rows whose state after a change could not be read. Any later read of the list settles them all. */
  const [unread, setUnread] = useState<readonly RhythmUnit["unitId"][]>([]);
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
    if (again.kind === "signedOut") return signIn();
    if (again.kind === "ready") setPart(again);
    setUnread((before) => again.kind === "ready" ? [] : [...before, unit.unitId]);
    if (outcome === "saved" || now?.enabled === enabled) {
      setAsked(null);
      // Another administrator can have changed it between the save and the read: the message follows what was read.
      setDone(now !== undefined && now.enabled !== enabled ? t.overtaken(nameOf(unit)) : (enabled ? t.savedOn : t.savedOff)(nameOf(unit)));
    } else setProblem(now === undefined ? t.unconfirmed : t.failed);
  };
  const check = async (unit: RhythmUnit) => {
    const again = await readRhythmUnits();
    if (again.kind === "signedOut") return signIn();
    if (again.kind !== "ready") return setCheckFailed(true);
    setPart(again);
    setUnread([]);
    setDone(t.checked(nameOf(unit)));
  };
  const clear = () => { setDone(null); setProblem(undefined); setCheckFailed(false); };
  const run = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    clear();
    try {
      await work();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const press = (unit: RhythmUnit) => {
    if (busy.current) return;
    if (unread.includes(unit.unitId)) return void run(() => check(unit));
    clear();
    setAsked(unit);
  };
  const action = (unit: RhythmUnit): { label: string; name: string } =>
    unread.includes(unit.unitId) ? { label: t.check, name: t.checkFor(nameOf(unit)) }
      : unit.enabled ? { label: t.turnOff, name: t.turnOffFor(nameOf(unit)) }
        : { label: t.turnOn, name: t.turnOnFor(nameOf(unit)) };

  if (part === null) return <Card level={2} title={t.title} busy />;
  if (part.kind !== "ready") {
    return (
      <>
        <Card level={2} title={t.title} error={facultySettingsMessages[part.kind]} />
        {part.kind === "unavailable" && <Buttons><Button tone="secondary" onClick={load}>{facultySettingsMessages.retry}</Button></Buttons>}
      </>
    );
  }
  return (
    <Card level={2} title={t.title}>
      <p>{t.lead}</p>
      {done !== null && <Notice tone="info"><span role="status">{done}</span></Notice>}
      {checkFailed && <Notice tone="warn"><span role="alert">{t.checkFailed}</span></Notice>}
      <div>
        {part.value.map((unit) => (
          <ActionRow key={unit.unitId ?? ""} label={nameOf(unit)} heading={nameOf(unit)}
            note={<>
              {unit.unitId === null && <p>{t.restNote}</p>}
              <p>{unread.includes(unit.unitId) ? t.unread : <>{unit.enabled ? t.on : t.off} {unit.changedAt === null ? t.neverChanged : t.changed(date(unit.changedAt), unit.changedByName)}</>}</p>
            </>}
            action={(
              <RowAction opens={!unread.includes(unit.unitId)} aria-label={action(unit).name} onClick={() => press(unit)}>{action(unit).label}</RowAction>
            )} />
        ))}
      </div>
      <Dialog open={asked !== null} title={asked === null ? t.title : t.dialogTitle(nameOf(asked))} dismissible={!saving} error={problem}
        onClose={() => setAsked(null)}
        actions={<>
          <Button tone="secondary" onClick={() => { if (!saving) setAsked(null); }} aria-disabled={saving || undefined}>{t.cancel}</Button>
          <Button busy={saving} onClick={() => { if (asked !== null) void run(() => attempt(asked)); }}>{saving ? t.saving : asked?.enabled === false ? t.confirmOn : t.confirmOff}</Button>
        </>}>
        <p>{asked?.enabled === false ? t.dialogOn : t.dialogOff}</p>
      </Dialog>
    </Card>
  );
}
