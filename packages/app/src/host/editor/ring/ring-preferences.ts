import type { RingItem } from "@ductura/ui";
import { BLOCK_TOOL_IDS } from "./block-tools";
import type { RingTools } from "./ring-tools";
import { inWorkOrder } from "./work-order";
import { ringHr as t } from "./messages.hr";

const KEY = "ductura.editor.ring-tools.v1";
export const MAX_FAVOURITES = 5;
const KNOWN: Record<RingContext, readonly string[]> = {
  text: ["bold", "italic", "underline", "mark", "list", "heading"],
  line: ["heading", "table", "image", "formula", "list", "table-grid"],
  cell: ["row-add", "column-add", "column-align", "remove", "table-remove", "row-remove", "column-remove"],
  block: ["bold", "italic", "underline", "mark", "list", "heading", ...BLOCK_TOOL_IDS],
};
type RingContext = "text" | "line" | "cell" | "block";
export type RingPreferences = Partial<Record<RingContext, string[]>>;
export const ringContext = ({ block, cell, range }: RingTools): RingContext =>
  block ? "block" : cell ? "cell" : range.from === range.to ? "line" : "text";

// The key outlives sign-out. Only known top-level action IDs belong here, never a label, range or text.
export function cleanPreferences(raw: unknown): RingPreferences {
  const clean: RingPreferences = {};
  if (!raw || typeof raw !== "object") return clean;
  for (const context of ["text", "line", "cell", "block"] as const) {
    const ids = (raw as Record<string, unknown>)[context];
    if (!Array.isArray(ids)) continue;
    const valid = ids.filter((id): id is string => typeof id === "string" && KNOWN[context].includes(id));
    if (valid.length) clean[context] = [...new Set(valid)].slice(0, MAX_FAVOURITES);
  }
  return clean;
}

export function readPreferences(fallback: RingPreferences = {}): RingPreferences {
  try {
    return cleanPreferences(JSON.parse(localStorage.getItem(KEY) ?? "{}"));
  } catch {
    return fallback;
  }
}

/** Read the other places afresh so that saving a line does not undo a change to cells in another tab. */
export function savePreferences(context: RingContext, ids: string[], current: RingPreferences): RingPreferences {
  const next = cleanPreferences({ ...readPreferences(current), [context]: ids });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Reads can still succeed when writes are blocked by a quota. Keep earlier unsaved choices, too.
    return cleanPreferences({ ...current, [context]: ids });
  }
  return next;
}

/** Optional shortcuts inherit the current cell's restrictions. Never promote deletion of the whole table. */
export function choices(tools: RingTools): readonly RingItem[] {
  if (!tools.cell) return tools.items;
  const items = [...tools.items];
  for (const action of tools.items.find(item => item.id === "remove")?.items ?? []) {
    if (action.id === "row-remove") items.push({ ...action, label: t.minusRow, name: t.removeRow });
    if (action.id === "column-remove") items.push({ ...action, label: t.minusColumn, name: t.removeColumn });
  }
  return items;
}

/**
 * On the ring of a block its own tools stand first; the text's tools are under "Svi alati". A specialist tool leads
 * where the work's profile has it and waits under "Svi alati" where it does not (ED-POB-103).
 */
export function defaultTools(tools: RingTools): readonly RingItem[] {
  const offer = tools.items.filter(item => item.id !== "table-grid");
  const profile: readonly string[] | undefined = tools.profileTools;
  const formula = profile && offer.find(item => item.id === "formula");
  // Only the empty line is ordered by the kind of work; the text's and the cell's tools keep one order.
  const ordered = ringContext(tools) === "line" ? inWorkOrder(offer, tools.workType) : offer;
  const rest = formula ? ordered.filter(item => item !== formula) : ordered;
  const led = formula && profile.includes("formula") ? [formula, ...rest] : rest;
  const own = (item: RingItem) => !!tools.block && (BLOCK_TOOL_IDS as readonly string[]).includes(item.id);
  return [...led.filter(own), ...led.filter(item => !own(item))].slice(0, MAX_FAVOURITES);
}

/** Resolve IDs against the live offer, preserving submenus, checked states and all schema restrictions. */
export function favourites(tools: RingTools, prefs: RingPreferences): readonly RingItem[] {
  const saved = prefs[ringContext(tools)] ?? [];
  const offer = choices(tools);
  const available = saved.flatMap(id => offer.filter(item => item.id === id));
  return available.length ? available : defaultTools(tools);
}

export const ALL = "ring-all";
export const CUSTOMISE = "ring-customise";
export function firstRing(tools: RingTools, prefs: RingPreferences): RingItem[] {
  const configure = { id: CUSTOMISE, label: t.customise, sample: { text: t.customise, style: { fontSize: 20 } } };
  return [...favourites(tools, prefs), {
    id: ALL, label: t.all, sample: { text: t.all, style: { fontSize: 20 } },
    items: [...tools.items, configure],
  }];
}

/** Choosing a tool already in the ring swaps the two positions. A blank stays blank until saved. */
export function chooseSlot(slots: readonly string[], index: number, id: string): string[] {
  const next = [...slots];
  const previous = next.indexOf(id);
  if (id && previous !== -1) next[previous] = next[index]!;
  next[index] = id;
  return next;
}
