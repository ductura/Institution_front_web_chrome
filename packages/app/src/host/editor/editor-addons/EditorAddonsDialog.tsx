"use client";

/** "Dodaci editora": the student's own switches for formulas and code (prototype rich.js `rmods`). */
import { Button, Chip, Dialog } from "@ductura/ui";

import type { ToolKey } from "../rules/profiles.ts";
import { ADDON_KEYS, addonCanBeOn, addonOn, addonReason, keepAddonChoice, type AddonChoices } from "./editor-addons";
import styles from "./EditorAddons.module.css";
import { editorAddonsHr as t } from "./messages.hr";

export function EditorAddonsDialog({ work, tools, choices, profileLabel, onClose }: {
  work: string; tools: readonly ToolKey[]; choices: AddonChoices; profileLabel?: string; onClose: () => void;
}) {
  return (
    <Dialog sheet open title={t.title} onClose={onClose} actions={<Button onClick={onClose}>{t.done}</Button>}>
      <p className={styles.intro}>{t.intro(profileLabel ?? "")}</p>
      {ADDON_KEYS.map((key) => {
        const on = addonOn(key, tools, choices);
        return (
          <div key={key} className={styles.row}>
            <span className={styles.text}>
              <b className={styles.name}>{t[key].name}</b>
              <span className={styles.desc}>{t[key].description}{t[addonReason(key, tools, choices)]}</span>
            </span>
            <Chip pressed={on} disabled={!addonCanBeOn(key, tools)} aria-label={`${t[key].name}: ${on ? t.on : t.off}`}
              onClick={() => { keepAddonChoice(work, key, !on); }}>{on ? t.on : t.off}</Chip>
          </div>
        );
      })}
      <p className={styles.where}>{t.where}</p>
    </Dialog>
  );
}
