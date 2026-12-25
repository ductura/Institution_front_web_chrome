/**
 * ED-OGL-3 §2.1: what the "Svi alati" dialog lists. The sample shows every command under its group (tools.js
 * `palette`) and hides what the query does not match (`filterPalette`); ours adds the recent ones on top, the
 * disabled entries with their reason, and the searched-only chapters and sources.
 */
import { foldSearch, searchMatcher, type Command } from "@ductura/ui";

import { PALETTE_GROUPS } from "./palette-groups";
import { SAMPLE_COMMANDS, sampleEntryId } from "./sample-commands";

/**
 * Place of a command in the sample's own key order (tools.js palette), so each group lists as the sample does: our
 * command that answers the entry, or the entry's own `sample:` id where none of ours does. Ours without a place go last.
 */
const SAMPLE_ORDER = new Map<string, number>(SAMPLE_COMMANDS.flatMap((entry, index) => [
  [`${entry.group}|${sampleEntryId(entry)}`, index] as const,
  ...(entry.ours ? [[`${entry.group}|${entry.ours}`, index] as const] : []),
]));
const place = (group: string, id: string) => SAMPLE_ORDER.get(`${group}|${id}`) ?? Number.MAX_SAFE_INTEGER;

export const RECENT_KEY = "ductura-ck-recent";
export const MAX_RECENT = 4;
/** Chapters and sources are shown for a typed query only, and no more than this many, so a long work stays one screen. */
export const MAX_SEARCH_ONLY = 20;

/** Words a command is found by and never shown: `was`, its own label where the sample's name replaced it, and `also`, other names. `keys`: the shortcut shown under it. */
export type ToolCommand = Command & { was?: string; also?: string; keys?: string };

export type ToolSection = { title: string; items: ToolCommand[]; recent?: true };

const rank = (title: string) => {
  const index = (PALETTE_GROUPS as readonly string[]).indexOf(title);
  return index < 0 ? PALETTE_GROUPS.length : index;
};

/** Sections for a query: the recent ones first (empty query), then the groups in the sample's order. */
export function toolSections(commands: readonly ToolCommand[], query: string, recent: readonly string[], recentTitle: string): ToolSection[] {
  const typed = foldSearch(query).trim() !== "";
  const match = searchMatcher(query);
  let searchOnly = 0;
  const shown = commands.filter((command) => {
    if (command.searchOnly && !typed) return false;
    // Why a tool is grey is no name of it: "stranica" must not find all that this page does not offer.
    if (!match(`${command.label} ${command.disabled ? "" : command.hint ?? ""} ${command.keys ?? ""} ${command.group} ${command.was ?? ""} ${command.also ?? ""}`)) return false;
    return !command.searchOnly || ++searchOnly <= MAX_SEARCH_ONLY;
  });
  const byId = new Map(shown.map((command) => [command.id, command]));
  const recents = typed ? [] : recent.map((id) => byId.get(id)).filter((command): command is ToolCommand => command !== undefined).slice(0, MAX_RECENT);
  const taken = new Set(recents.map((command) => command.id));
  const titles: string[] = [];
  for (const command of shown) if (!taken.has(command.id) && !titles.includes(command.group)) titles.push(command.group);
  titles.sort((a, b) => rank(a) - rank(b));
  const sections: ToolSection[] = titles.map((title) => ({ title, items: shown.filter((command) => command.group === title && !taken.has(command.id)).sort((a, b) => place(title, a.id) - place(title, b.id)) }));
  return recents.length > 0 ? [{ title: recentTitle, items: recents, recent: true }, ...sections] : sections;
}

/**
 * The entry a typed query marks, and Enter runs: the tool of that very name, else one with a word that starts so, our own
 * names before other programs'; else the first that merely holds the letters. So "opis" marks the table with its caption and
 * not "Popis", and a chapter or a source, whose Enter would write into the text, never stands before a tool found by name.
 */
export function firstTool(items: readonly ToolCommand[], query: string): number {
  const words = (value: string) => foldSearch(value).trim().replace(/\s+/g, " ");
  const typed = words(query);
  const own = (command: ToolCommand) => [command.label, command.was ?? ""];
  const other = (command: ToolCommand) => (command.also ?? "").split(",");
  const same = (name: string) => words(name) === typed;
  const starts = (name: string) => ` ${words(name)}`.includes(` ${typed}`);
  for (const [names, fits] of [[own, same], [other, same], [own, starts], [other, starts]] as const) {
    const at = items.findIndex((command) => !command.disabled && !command.searchOnly && names(command).some(fits));
    if (at >= 0) return at;
  }
  return items.findIndex((command) => !command.disabled);
}

/** Arrow keys over the runnable items; wraps; -1 when none can run. */
export function stepTool(items: readonly Command[], from: number, step: 1 | -1): number {
  const count = items.length;
  for (let k = 1; k <= count; k++) {
    const index = (((from + step * k) % count) + count) % count;
    if (!items[index]?.disabled) return index;
  }
  return -1;
}

export function pushRecent(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((entry) => entry !== id)].slice(0, MAX_RECENT);
}

/** Remembered locally, under the key the shared palette used, so the student's recent commands carry over. */
export function readRecent(): string[] {
  try {
    const value: unknown = JSON.parse(globalThis.localStorage?.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function saveRecent(recent: readonly string[]): void {
  try {
    globalThis.localStorage?.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    /* no storage: the dialog still works */
  }
}
