"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { Button, Checkbox, TextField } from "@ductura/ui";

import { personalStore, type PersonalStore } from "../../settings/personal/store";
import { minuteOfTime, QUIET_KEYS, quietText as t, timeOfMinute, useQuietHours, type QuietChoice } from "./quiet-hours";

type Status = { readonly tone: "status" | "alert"; readonly text: string } | null;
/** What the person changed and has not saved; the rest follows the server. */
type Draft = { enabled?: boolean; start?: string; end?: string; weekend?: boolean };

/** The choice of quiet hours: saved as personal settings, shown as saved only once the server kept it. */
export function QuietHoursSettings({ store = personalStore() }: { store?: PersonalStore | undefined }) {
  const headingId = useId();
  const { quiet, active, origin } = useQuietHours(store);
  const [asked, setAsked] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    let live = true;
    void store.load().then(() => { if (live) setAsked(true); });
    return () => { live = false; };
  }, [store]);

  const retry = () => {
    setAsked(false);
    void store.load(true).then(() => setAsked(true));
  };
  const change = (next: Draft) => {
    setStatus(null);
    setDraft((current) => ({ ...current, ...next }));
  };

  const enabled = draft.enabled ?? quiet.enabled;
  const start = draft.start ?? timeOfMinute(quiet.startMinute);
  const end = draft.end ?? timeOfMinute(quiet.endMinute);
  const weekend = draft.weekend ?? quiet.weekend;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const startMinute = minuteOfTime(start);
    const endMinute = minuteOfTime(end);
    if (startMinute === null || endMinute === null) return setStatus({ tone: "alert", text: t.badTime });
    if (enabled && !weekend && startMinute === endMinute) return setStatus({ tone: "alert", text: t.empty });
    const wanted: QuietChoice = { enabled, startMinute, endMinute, weekend };
    // "enabled" goes last, so a failure on the way never turns on a period the person did not choose.
    const order = ["startMinute", "endMinute", "weekend", "enabled"] as const;
    setSaving(true);
    setStatus(null);
    for (const field of order) {
      if (wanted[field] === quiet[field]) continue;
      const saved = await store.save(QUIET_KEYS[field], wanted[field]);
      if (saved !== "saved") {
        setSaving(false);
        return setStatus({ tone: "alert", text: saved === "signedOut" ? t.signedOut : t.failed });
      }
    }
    setSaving(false);
    setDraft({});
    setStatus({ tone: "status", text: t.saved });
  };

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId}>{t.heading}</h3>
      {origin === "none" ? (
        asked
          ? <><p role="status">{t.unavailable}</p><Button type="button" onClick={retry}>{t.retry}</Button></>
          : <p role="status">{t.loading}</p>
      ) : (
        <form noValidate onSubmit={(event) => void save(event)}>
          <p>{t.hint}</p>
          {active ? <p role="status">{t.active}</p> : null}
          <Checkbox label={t.enabled} checked={enabled} disabled={saving} onChange={(event) => change({ enabled: event.target.checked })} />
          <TextField type="time" label={t.start} value={start} busy={saving} onChange={(event) => change({ start: event.target.value })} />
          <TextField type="time" label={t.end} value={end} busy={saving} onChange={(event) => change({ end: event.target.value })} />
          <Checkbox label={t.weekend} checked={weekend} disabled={saving} onChange={(event) => change({ weekend: event.target.checked })} />
          <Button type="submit" busy={saving}>{saving ? t.saving : t.save}</Button>
          {status === null ? null : <p role={status.tone}>{status.text}</p>}
        </form>
      )}
    </section>
  );
}
