import { editorHelpHr } from "../../../lib/i18n/messages.hr";

export const warnings = editorHelpHr.warnings;
export type Warning = keyof typeof warnings;
export type Level = keyof typeof editorHelpHr.levels;
export const warningKeys = Object.keys(warnings) as Warning[];
const presets: Record<Exclude<Level, "custom">, readonly Warning[]> = {
  calm: ["cmt"],
  basic: ["paste", "claim", "term", "abbr", "long", "cmt"],
  all: warningKeys,
};
export const settingsKey = "ductura:editor-help";
/** ED-82: told on the window when the settings change, so the hints in the text follow at once. */
export const HELP_CHANGED = "ductura:editor-help-changed";
export type HelpSettings = { enabled: readonly Warning[]; level: Level };
export const defaultHelp: HelpSettings = { enabled: presets.basic, level: "basic" };

export function levelOf(enabled: readonly Warning[]): Level {
  return (Object.keys(presets) as (keyof typeof presets)[])
    .find((level) => presets[level].length === enabled.length && presets[level].every((key) => enabled.includes(key))) ?? "custom";
}

export function forLevel(level: Level, enabled: readonly Warning[]): readonly Warning[] {
  return level === "custom" ? enabled : presets[level];
}

export function toggleWarning(enabled: readonly Warning[], key: Warning): readonly Warning[] {
  return enabled.includes(key) ? enabled.filter((warning) => warning !== key) : [...enabled, key];
}

export function readHelp(read: () => string | null): HelpSettings {
  try {
    const value = JSON.parse(read() ?? "null") as { enabled?: unknown; level?: unknown } | null;
    if (Array.isArray(value?.enabled) && value.enabled.every((entry) => warningKeys.includes(entry))) {
      const enabled = Array.from(new Set<Warning>(value.enabled));
      return { enabled, level: value.level === "custom" ? "custom" : levelOf(enabled) };
    }
  } catch { /* Unavailable storage or a value from an older editor. */ }
  return defaultHelp;
}

// IDE-R17: only optional underlines can be overridden for one manuscript.
// The writing-help prefix follows the existing device-owner sign-out/restore lifecycle.
export const workHelpKey = (scope: string, documentId: string) => scope.trim() && documentId.trim()
  ? `ductura.writing-help.hints:${JSON.stringify([scope, documentId])}` : null;
export const advisoryKeys: readonly Warning[] = ["claim", "term", "abbr", "long", "colloq", "absolute", "first", "passive", "trans", "short"];
export const advisory = (key: Warning) => advisoryKeys.includes(key);
export type HelpChange = HelpSettings & { workKey?: string | null };

export function workSettings(settings: HelpSettings, choices: readonly Warning[], custom = false): HelpSettings {
  const enabled = warningKeys.filter(key => (advisory(key) ? choices : settings.enabled).includes(key));
  const matched = (Object.keys(presets) as (keyof typeof presets)[]).find(level =>
    warningKeys.every(key => !advisory(key) || presets[level].includes(key) === enabled.includes(key)));
  return { enabled, level: custom ? "custom" : matched ?? "custom" };
}

export function readWorkHelp(read: (key: string) => string | null, workKey: string | null): HelpSettings {
  const global = readHelp(() => read(settingsKey));
  if (!workKey) return global;
  try {
    const value: unknown = JSON.parse(read(workKey) ?? "null");
    if (typeof value === "object" && value !== null && "enabled" in value && Array.isArray(value.enabled) &&
        value.enabled.every(entry => warningKeys.includes(entry) && advisory(entry))) {
      return workSettings(global, value.enabled, "level" in value && value.level === "custom");
    }
  } catch { /* Fall back to the existing device settings. */ }
  return global;
}

// The open work's key, held by useEditorHelp. A card that mounts later (a drawer on a narrow screen) has missed
// HELP_CHANGED, and the panels around the text do not know the person's scope to build the key themselves.
let openWorkKey: string | null = null;
export function holdWorkKey(workKey: string | null) {
  openWorkKey = workKey;
  return () => { if (openWorkKey === workKey) openWorkKey = null; };
}
/** The settings as they apply to the open work: what every reader outside the dialog shows. */
export const readOpenWorkHelp = (read: (key: string) => string | null) => readWorkHelp(read, openWorkKey);

export function writeWorkHelp(write: (key: string, value: string) => void, workKey: string | null, settings: HelpSettings) {
  const stored = workKey ? { enabled: settings.enabled.filter(advisory), level: settings.level } : settings;
  try { write(workKey ?? settingsKey, JSON.stringify(stored)); } catch { /* The page still receives HELP_CHANGED. */ }
}
