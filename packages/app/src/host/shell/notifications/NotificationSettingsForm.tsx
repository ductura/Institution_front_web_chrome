"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Button, Checkbox } from "@ductura/ui";

import {
  NOTIFICATION_KINDS, unavailableNotificationSettings, useLocale,
  type NotificationSettings, type NotificationSettingsPort,
} from "../../../i18n";

type Status = { readonly tone: "status" | "alert"; readonly text: string } | null;

/**
 * The in-app notification settings behind their port (M11.5): the same form in the
 * profile and in the window the bell's gear opens (Daniel 3. 12.).
 */
export function NotificationSettingsForm({ notifications = unavailableNotificationSettings }: { notifications?: NotificationSettingsPort }) {
  const p = useLocale().app.profile;
  const [settings, setSettings] = useState<NotificationSettings | "loading" | "unavailable">("loading");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    let live = true;
    void notifications.read().then((read) => {
      if (live) setSettings(read.kind === "ready" ? read.settings : "unavailable");
    });
    return () => {
      live = false;
    };
  }, [notifications]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (typeof settings === "string") return;
    setSaving(true);
    setStatus(null);
    const saved = await notifications.save(settings);
    setSaving(false);
    if (saved.kind === "saved") {
      setSettings(saved.settings);
      setStatus({ tone: "status", text: p.notifications.saved });
    } else setStatus({ tone: "alert", text: p.notifications.failed });
  };

  return (
    <>
      <p>{p.notifications.hint}</p>
      {settings === "loading" ? <p role="status">{p.notifications.loading}</p>
        : settings === "unavailable" ? <p role="status">{p.notifications.unavailable}</p>
        : (
          <form onSubmit={(event) => void save(event)}>
            {NOTIFICATION_KINDS.map((kind) => (
              <Checkbox
                key={kind}
                label={p.notifications.kinds[kind]}
                checked={settings[kind]}
                onChange={(event) => setSettings({ ...settings, [kind]: event.target.checked })}
              />
            ))}
            <Button type="submit" busy={saving}>{saving ? p.notifications.saving : p.notifications.save}</Button>
            {status === null ? null : <p role={status.tone}>{status.text}</p>}
          </form>
        )}
    </>
  );
}
