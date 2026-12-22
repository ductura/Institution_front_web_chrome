"use client";

import { useEffect, useState } from "react";
import { Card, Checkbox, Select, ShortcutList } from "@ductura/ui";

import fields from "../../shared/form/form-fields.module.css";
import { useLocale } from "../../../i18n";
import type { PersonalStore } from "../personal/store";
import { shellShortcutsHr } from "../../shell/shortcuts/messages.hr";
import { isShortcutPreset, SHORTCUT_PRESETS, shellShortcutGroups } from "../../shell/shortcuts/shell-shortcuts";
import { useShortcutSettings } from "../../shell/shortcuts/use-shortcut-settings";

/** Ctrl on Windows and Linux, Cmd on a Mac; read after mount so the server and the first paint agree. */
export function useIsMac(): boolean {
  const [isMac, setIsMac] = useState(false);
  useEffect(() => setIsMac(/Mac|iPhone|iPad/u.test(navigator.platform ?? "")), []);
  return isMac;
}

/**
 * POST-WEB-PRECACI-IZGLED: "Prečaci" in the profile. Shortcuts on or off, the single-key shortcut and the layout,
 * kept on the person's account (POST-WEB-PRECACI-LOGIKA), and below them the shortcuts that fire now.
 */
export function ShortcutsSettings({ store }: { store?: PersonalStore }) {
  const s = useLocale().app.profile.shortcuts;
  const r = useLocale().app.profile.region;
  const view = useShortcutSettings(store);
  const isMac = useIsMac();
  const { settings, locked } = view;
  const error = view.problem === null ? undefined : view.problem === "signedOut" ? r.signedOut : r.failed;
  // The single key does nothing while shortcuts are off or the layout has none, so it is not offered then.
  const singleKeyOffered = settings.enabled && settings.preset === "standardni";

  return (
    <Card level={2} title={s.heading}>
      <p>{s.hint}</p>
      <div className={fields.fields}>
        <Checkbox
          label={s.enabled}
          checked={settings.enabled}
          disabled={locked.enabled || view.saving}
          hint={locked.enabled ? r.locked : undefined}
          onChange={(event) => void view.setEnabled(event.target.checked)}
        />
        <Select
          label={s.preset}
          value={settings.preset}
          hint={locked.preset ? r.locked : s.presetHint}
          busy={view.saving}
          disabled={locked.preset || !settings.enabled}
          options={SHORTCUT_PRESETS.map((preset) => ({ value: preset, label: s.presets[preset] }))}
          onChange={(event) => {
            const next = event.target.value;
            if (isShortcutPreset(next) && next !== settings.preset) void view.setPreset(next);
          }}
        />
        <Checkbox
          label={s.singleKey}
          checked={settings.singleKey && singleKeyOffered}
          disabled={locked.singleKey || view.saving || !singleKeyOffered}
          hint={locked.singleKey ? r.locked : settings.enabled && !singleKeyOffered ? s.singleKeyNone : undefined}
          error={error}
          onChange={(event) => void view.setSingleKey(event.target.checked)}
        />
      </div>
      <ShortcutList groups={shellShortcutGroups(settings, isMac).map((group) => ({ ...group, title: s.now }))} emptyText={shellShortcutsHr.allOff} />
    </Card>
  );
}
