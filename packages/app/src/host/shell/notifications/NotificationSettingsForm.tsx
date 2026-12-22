"use client";

import { StudentMutes, studentSettings } from "./student-settings";
import { useContext, useMemo, useRef, useEffect, useState, type FormEvent } from "react";

import { Button, Checkbox } from "@ductura/ui";

import {
  NOTIFICATION_KINDS, unavailableNotificationSettings, useLocale,
  type NotificationSettings, type NotificationSettingsPort,
} from "../../../i18n";

import { contractInbox, readMutedKinds, WORK_EVENT_KINDS, writeMutedKinds, type InboxTransport, type WorkEventKind } from "./inbox";
import { DigestSettings } from "./DigestSettings";
import { QuietHoursSettings } from "./QuietHoursSettings";
import { teacherSettings } from "./text";
import type { PersonalStore } from "../../settings/personal/store";

type Status = { readonly tone: "status" | "alert"; readonly text: string } | null;

/**
 * The in-app notification settings behind their port (M11.5): the same form in the
 * profile and in the window the bell's gear opens (Daniel 3. 12.).
 */
export function NotificationSettingsForm({ notifications: port, teacher, studentInbox, personal }: { notifications?: NotificationSettingsPort; teacher?: InboxTransport; studentInbox?: InboxTransport; personal?: PersonalStore }) {
  const queue = useContext(StudentMutes);
  const notifications = useMemo(() => port ?? (queue ? studentSettings(studentInbox ?? contractInbox(), queue) : unavailableNotificationSettings), [port, queue, studentInbox]);
  const [revision, retry] = useState(0);
  const dirty = useRef(false);
  const pending = useRef(false);
  useEffect(() => queue?.subscribe(() => {
    if (!dirty.current && !pending.current) retry(n => n + 1);
  }), [queue]);
  const p = useLocale().app.profile;
  const [settings, setSettings] = useState<NotificationSettings | "loading" | "unavailable">("loading");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    let live = true;
    setSettings("loading");
    setStatus(null);
    void notifications.read().then((read) => {
      if (live) setSettings(read.kind === "ready" ? read.settings : "unavailable");
    });
    return () => {
      live = false;
    };
  }, [notifications, revision]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (typeof settings === "string" || pending.current) return;
    pending.current = true;
    setSaving(true);
    setStatus(null);
    const saved = await notifications.save(settings);
    pending.current = false;
    setSaving(false);
    if (saved.kind === "saved") {
      dirty.current = false;
      setSettings(saved.settings);
      setStatus({ tone: "status", text: p.notifications.saved });
    } else setStatus({ tone: "alert", text: p.notifications.failed });
  };

  return (
    <>
      <p>{p.notifications.hint}</p>
      {settings === "loading" ? <p role="status">{p.notifications.loading}</p>
        : settings === "unavailable" ? <><p role="status">{p.notifications.unavailable}</p>
          {queue && <Button type="button" onClick={() => retry(n => n + 1)}>{p.notifications.retry}</Button>}</>
        : (
          <form onSubmit={(event) => void save(event)}>
            {NOTIFICATION_KINDS.map((kind) => settings[kind] === undefined ? null : (
              <Checkbox
                key={kind}
                label={p.notifications.kinds[kind]}
                checked={settings[kind]}
                disabled={saving}
                onChange={(event) => {
                  dirty.current = true;
                  setStatus(null);
                  setSettings({ ...settings, [kind]: event.target.checked });
                }}
              />
            ))}
            <Button type="submit" busy={saving}>{saving ? p.notifications.saving : p.notifications.save}</Button>
            {status === null ? null : <p role={status.tone}>{status.text}</p>}
          </form>
        )}
      <DigestSettings store={personal} />
      {teacher === undefined ? null : <TeacherKinds inbox={teacher} />}
      <QuietHoursSettings store={personal} />
    </>
  );
}

/**
 * The teacher's kinds in the muted set (notifications.muted-kinds-all): a switch is on while the kind is shown. The PUT replaces the
 * whole set, so the set the server keeps is read first; a switch changes only after the server answers (B-6), never on a guess.
 */
function TeacherKinds({ inbox }: { inbox: InboxTransport }) {
  const [muted, setMuted] = useState<readonly string[] | "loading" | "unavailable">("loading");
  const labels = useLocale().app.profile.notifications;
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void readMutedKinds(inbox).then((kept) => { if (live) setMuted(kept ?? "unavailable"); });
    return () => { live = false; };
  }, [inbox]);

  const toggle = async (kind: WorkEventKind, shown: boolean) => {
    setBusy(true);
    setStatus({ tone: "status", text: labels.saving });
    const kept = await readMutedKinds(inbox);
    const next = kept === null ? null : await writeMutedKinds(inbox, shown ? kept.filter((k) => k !== kind) : [...new Set([...kept, kind])]);
    setBusy(false);
    if (next === null) setStatus({ tone: "alert", text: teacherSettings.failed });
    else {
      setMuted(next);
      setStatus({ tone: "status", text: labels.saved });
    }
  };

  return (
    <section aria-labelledby="postavke-obavijesti-nastavnik">
      <h3 id="postavke-obavijesti-nastavnik">{teacherSettings.heading}</h3>
      {muted === "loading" ? <p role="status">{teacherSettings.loading}</p>
        : muted === "unavailable" ? <p role="status">{teacherSettings.unavailable}</p>
        : (
          <>
            <p>{teacherSettings.hint}</p>
            {WORK_EVENT_KINDS.map((kind) => (
              <Checkbox
                key={kind}
                label={teacherSettings.kinds[kind]}
                checked={!muted.includes(kind)}
                disabled={busy}
                onChange={(event) => void toggle(kind, event.target.checked)}
              />
            ))}
            {status === null ? null : <p role={status.tone}>{status.text}</p>}
          </>
        )}
    </section>
  );
}
