/**
 * SVI-ALATI: what the "Svi alati" window lists. Nothing typed: the open tab, or on "Sve" the last used tools and then every
 * heading (tool-tabs.ts). Typed: what fits best, then the rest under their headings, and the chapters and sources.
 */
import { foldSearch, searchMatcher, type Command } from "@ductura/ui";

import { toolKey } from "./tool-key";
import { ALL_TOOLS, placeOf, TOOL_SHELVES, type ToolTab } from "./tool-tabs";

export const RECENT_KEY = "ductura-ck-recent";
export const MAX_RECENT = 4;
/** Chapters and sources are shown for a typed query only, and no more than this many, so a long work stays one screen. */
export const MAX_SEARCH_ONLY = 20;

/** Words a command is found by and never shown: `was`, its own label where the sample's name replaced it, and `also`, other names. `keys`: the shortcut shown under it. */
export type ToolCommand = Command & { was?: string; also?: string; keys?: string };

/** NAR-3: "dj" finds "đ" (folded to "d"), as in the slash menu; both sides are folded alike. */
const loose = (value: string) => foldSearch(value).replace(/dj/g, "d");

export type ToolSection = { title: string; items: ToolCommand[] };
export type ToolView = { query: string; tab?: ToolTab; recent?: readonly string[]; recentTitle: string; bestTitle: string };
export const MAX_BEST = 5;

/** The place in the whole window, so that of two tools that fit alike the one listed first is the better. */
const order = (command: ToolCommand) => { const { at, k } = placeOf(command.id, command.group); return at * 1000 + Math.min(k, 999); };

/** The commands under their headings, each once; the chapters and sources keep their own heading, after the tools. */
function shelved(commands: readonly ToolCommand[], tab: ToolTab): ToolSection[] {
  // The palette may list a tool in two of its groups; here it stands once, as the one that runs.
  const once = new Map<string, ToolCommand>();
  for (const command of commands) if (!command.searchOnly && (once.get(toolKey(command.id))?.disabled ?? true)) once.set(toolKey(command.id), command);
  const tools = [...once.values()].map((command) => ({ command, place: placeOf(command.id, command.group) })).sort((a, b) => a.place.k - b.place.k);
  const own = TOOL_SHELVES.map((shelf, at) => ({ title: shelf.title, items: shelf.tab === tab || tab === ALL_TOOLS ? tools.filter((tool) => tool.place.at === at).map((tool) => tool.command) : [] }));
  const found = commands.filter((command) => command.searchOnly);
  const titles = [...new Set(found.map((command) => command.group))];
  return [...own, ...titles.map((title) => ({ title, items: found.filter((command) => command.group === title) }))].filter((section) => section.items.length > 0);
}

export function toolSections(commands: readonly ToolCommand[], { query, tab = ALL_TOOLS, recent = [], recentTitle, bestTitle }: ToolView): ToolSection[] {
  const typed = foldSearch(query).trim() !== "";
  const match = searchMatcher(loose(query));
  let searchOnly = 0;
  const shown = commands.filter((command) => {
    if (command.searchOnly && !typed) return false;
    // Why a tool is grey is no name of it: "stranica" must not find all that this page does not offer.
    if (!match(loose(`${command.label} ${command.disabled ? "" : command.hint ?? ""} ${command.keys ?? ""} ${command.group} ${command.was ?? ""} ${command.also ?? ""}`))) return false;
    return !command.searchOnly || ++searchOnly <= MAX_SEARCH_ONLY;
  });
  const lead = typed ? bestTools([...shown].sort((a, b) => order(a) - order(b)), query)
    : tab === ALL_TOOLS ? recent.map((id) => shown.find((command) => command.id === id)).filter((command) => command !== undefined).slice(0, MAX_RECENT) : [];
  const rest = shelved(shown.filter((command) => !lead.includes(command)), typed ? ALL_TOOLS : tab);
  return lead.length > 0 ? [{ title: typed ? bestTitle : recentTitle, items: lead }, ...rest] : rest;
}

/**
 * What a typed query means most likely, the best first: the tool of that very name, then one with a word that starts so, our
 * own names before other programs'. So "opis" marks the table with its caption and not "Popis", and a chapter or a source,
 * whose Enter would write into the text, never stands before a tool found by name.
 */
export function bestTools(items: readonly ToolCommand[], query: string): ToolCommand[] {
  const words = (value: string) => loose(value).trim().replace(/\s+/g, " ");
  const typed = words(query);
  const own = (command: ToolCommand) => [command.label, command.was ?? ""];
  const other = (command: ToolCommand) => (command.also ?? "").split(",");
  const same = (name: string) => words(name) === typed;
  const starts = (name: string) => ` ${words(name)}`.includes(` ${typed}`);
  const best = new Set<ToolCommand>();
  for (const [names, fits] of [[own, same], [other, same], [own, starts], [other, starts]] as const) {
    for (const command of items) if (!command.disabled && !command.searchOnly && names(command).some(fits)) best.add(command);
  }
  return [...best].slice(0, MAX_BEST);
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
