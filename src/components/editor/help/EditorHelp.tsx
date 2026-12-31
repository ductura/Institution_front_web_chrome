"use client";

import { Button, Checkbox, Dialog } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { editorHelpHr as t } from "../../../lib/i18n/messages.hr";
import {
  advisory, defaultHelp, forLevel, HELP_CHANGED, levelOf, holdWorkKey, readWorkHelp, settingsKey, toggleWarning,
  warningKeys, warnings, workHelpKey, workSettings, writeWorkHelp, type HelpChange, type HelpSettings, type Level, type Warning,
} from "./preferences";
import { WhatIsRecorded } from "./what-is-recorded";
import styles from "./EditorHelp.module.css";

const read = (key: string) => localStorage.getItem(key);
const write = (key: string, value: string) => localStorage.setItem(key, value);
const announce = (settings: HelpSettings, workKey: string | null) =>
  window.dispatchEvent(new CustomEvent<HelpChange>(HELP_CHANGED, { detail: { ...settings, workKey } }));

export function useEditorHelp(scope?: string | null, documentId = "") {
  const workKey = workHelpKey(scope ?? "", documentId);
  const inactive = scope !== undefined && !workKey;
  const [settings, setSettings] = useState(defaultHelp);
  useEffect(() => holdWorkKey(workKey), [workKey]);
  useEffect(() => {
    if (inactive) { setSettings(defaultHelp); return; }
    const load = () => {
      const next = readWorkHelp(read, workKey);
      setSettings(next);
      if (workKey) announce(next, workKey);
    };
    load();
    const changed = (event: StorageEvent) => {
      if (event.key === null || event.key === settingsKey || event.key === workKey) load();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [workKey, inactive]);
  const show = (next: HelpSettings) => {
    setSettings(next);
    announce(next, workKey);
  };
  const save = (next: HelpSettings) => {
    if (inactive) return;
    const result = workKey ? workSettings(settings, next.enabled, next.level === "custom") : next;
    writeWorkHelp(write, workKey, result);
    show(result);
  };
  return {
    ...settings,
    restore: workKey ? () => {
      try { localStorage.removeItem(workKey); } catch { /* This page can still use the defaults. */ }
      show(readWorkHelp(read, null));
    } : undefined,
    choose: (level: Level) => save({ level, enabled: forLevel(level, settings.enabled) }),
    toggle: (key: Warning) => {
      if (inactive) return;
      const enabled = toggleWarning(settings.enabled, key);
      if (workKey && !advisory(key)) {
        // The existing visibility controls for paste and comments keep their device-wide scope.
        const global = readWorkHelp(read, null);
        writeWorkHelp(write, null, { ...global, enabled: toggleWarning(global.enabled, key) });
        show({ ...settings, enabled });
      } else {
        save(workKey ? workSettings(settings, enabled) : { enabled, level: levelOf(enabled) });
      }
    },
  } as const;
}

/** ED-125: the help level in words, for the row in the Rad group. */
export const helpLevelLine = (level: Level) => t.panelLine.replace("{level}", t.levels[level]);

/** ED-125 (prototype panels.upute): what is underlined now, and a way to the settings dialog. */
export function HelpLevelRow({ level, onChange }: { level: Level; onChange: () => void }) {
  return <p data-help-level="">
    {helpLevelLine(level)}{" "}
    <Button tone="quiet" aria-haspopup="dialog" onClick={onChange}>{t.panelChange}</Button>
  </p>;
}

export type EditorHelpView = "writing" | "firstSentence" | "recorded";
type Notice = {
  course: string;
  title: string;
  due?: string;
  length?: { min: number; max: number };
  /** Published instructions and permitted tools for this assignment. */
  instructions: ReactNode;
};

type Props = {
  view: EditorHelpView | null;
  onClose: () => void;
  help: ReturnType<typeof useEditorHelp>;
  counts?: Partial<Record<Warning, number>>;
  notice?: Notice;
  /** The work surface still passes this from the previous first-run hint. */
  fresh?: boolean;
  /** The open work: "Što Ductura bilježi" reads its rhythm setting (PIL-P1-RITAM-PREKIDAC). */
  documentId?: string;
  /** The assignment of the open work: "Što Ductura bilježi" lists its conversations with the assistant. */
  assignmentId?: string;
};

export function EditorHelpDialogs({ view, onClose, help, counts, notice, documentId, assignmentId }: Props) {
  return <>
    <Dialog sheet open={view === "writing"} title={t.settingsTitle} onClose={onClose}>
      <p className={styles.quiet}>{t.settingsIntro}</p>
      {help.restore && <p className={styles.quiet}>Odabir savjeta vrijedi za ovaj rad. Prikaz podrijetla teksta i komentara vrijedi za sve radove na uređaju.</p>}
      <div className={styles.levels}>
        {(Object.keys(t.levels) as Level[]).map((level) => (
          <Button key={level} tone="quiet" aria-pressed={help.level === level} onClick={() => help.choose(level)}>
            {t.levels[level]}
          </Button>
        ))}
      </div>
      {warningKeys.map((key) => {
        const [label, hint] = warnings[key];
        const count = counts?.[key];
        return <Checkbox key={key} label={label} checked={help.enabled.includes(key)} onChange={() => help.toggle(key)}
          hint={count ? `${hint}, ${t.inText.replace("{count}", String(count))}` : hint} />;
      })}
      {help.restore && <Button tone="quiet" onClick={help.restore}>Vrati zadane savjete za ovaj rad</Button>}
    </Dialog>
    <Dialog sheet open={view === "firstSentence" && Boolean(notice)} title={t.firstSentence} onClose={onClose}>
      {notice && <>
        <div className={styles.assignment}>
          <strong>{notice.course} / {notice.title}</strong>
          <p className={styles.quiet}>{[
            notice.due && t.due.replace("{date}", notice.due),
            notice.length && t.length.replace("{min}", String(notice.length.min)).replace("{max}", String(notice.length.max)),
          ].filter(Boolean).join(", ")}</p>
        </div>
        {notice.instructions}
      </>}
    </Dialog>
    <Dialog sheet page open={view === "recorded"} title={t.recorded} onClose={onClose}>
      <WhatIsRecorded documentId={documentId} assignmentId={assignmentId} />
    </Dialog>
  </>;
}
