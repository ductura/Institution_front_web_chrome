"use client";

import { useId, useState } from "react";

import { Select } from "@ductura/ui";

import type { PersonalStore } from "../../settings/personal/store";
import { usePersonalSetting, type PersonalSettingView } from "../../settings/personal/use-personal-setting";
import { digestSettingsText as t } from "./text";

const FREQUENCIES = ["off", "daily", "weekly"] as const;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * POST-WEB-SAZETAK: how often the summary comes (off, daily, weekly) and at which hour, kept on the person's account
 * (settings.personal: notifications.digest, notifications.digest_hour). A choice shows only once the server kept it (B-6).
 */
export function DigestSettings({ store }: { store?: PersonalStore | undefined }) {
  const id = useId();
  const frequency = usePersonalSetting("notifications.digest", "off", store);
  const hour = usePersonalSetting("notifications.digest_hour", 8, store);
  const [saved, setSaved] = useState(false);
  const saving = frequency.saving || hour.saving;
  const errorOf = (view: PersonalSettingView<string> | PersonalSettingView<number>) => (view.problem === null ? undefined : t[view.problem]);
  const keep = (save: Promise<string>) => {
    setSaved(false);
    void save.then((result) => setSaved(result === "saved"));
  };

  return (
    <div role="group" aria-labelledby={id}>
      <h3 id={id}>{t.heading}</h3>
      {frequency.setting === null || hour.setting === null ? <p>{t.loading}</p> : (
        <>
          <p>{t.hint}</p>
          <Select
            label={t.frequency}
            value={frequency.value}
            error={errorOf(frequency)}
            busy={frequency.saving}
            disabled={frequency.locked}
            options={FREQUENCIES.map((value) => ({ value, label: t.frequencies[value] }))}
            onChange={(event) => {
              const next = FREQUENCIES.find((value) => value === event.target.value);
              if (next !== undefined && next !== frequency.value) keep(frequency.save(next));
            }}
          />
          <Select
            label={t.hour}
            value={String(hour.value)}
            error={errorOf(hour)}
            busy={hour.saving}
            disabled={hour.locked || frequency.value === "off"}
            options={HOURS.map((value) => ({ value: String(value), label: `${String(value).padStart(2, "0")}:00` }))}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (HOURS.includes(next) && next !== hour.value) keep(hour.save(next));
            }}
          />
          <p role="status">{saving ? t.saving : saved ? t.saved : ""}</p>
        </>
      )}
    </div>
  );
}
