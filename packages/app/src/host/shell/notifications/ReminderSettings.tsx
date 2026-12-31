"use client";

import { useState } from "react";
import { Select } from "@ductura/ui";
import { KEY_NAMES, VALUE_NAMES } from "../../setting-names/names.hr";
import type { PersonalStore } from "../../settings/personal/store";
import { usePersonalSetting } from "../../settings/personal/use-personal-setting";
import { digestSettingsText as wording } from "./text";

const key = "notifications.reminder_offsets";
const options = Object.entries(VALUE_NAMES[key] ?? {}).map(([value, label]) => ({ value, label }));

/** Only present when this person's settings contract offers an offset. */
export function ReminderSettings({ store }: { store?: PersonalStore | undefined }) {
  const offset = usePersonalSetting(key, "off", store);
  const [saved, markSaved] = useState(false);
  if (!offset.setting || !options.some(o => o.value === offset.setting?.value)) return null;
  return <div>
    <Select label={KEY_NAMES[key] ?? "Podsjetnik prije roka"} value={offset.value}
      options={options} disabled={offset.locked || offset.saving} busy={offset.saving}
      error={offset.problem ? wording[offset.problem] : undefined}
      onChange={event => {
        const value = event.target.value;
        if (offset.locked || offset.saving || value === offset.value || !options.some(o => o.value === value)) return;
        markSaved(false);
        void offset.save(value).then(result => markSaved(result === "saved"));
      }} />
    {offset.locked && <small>Vrijeme podsjetnika određuje ustanova.</small>}
    <p role="status">{offset.saving ? "Spremam vrijeme podsjetnika" : saved ? "Vrijeme podsjetnika je spremljeno." : ""}</p>
  </div>;
}
