// ED-OGL-7: the model of "Prilagodi panele": three layouts (Pisanje, Istraživanje, Završni pregled) per device, each with the
// left and right panels that are on and their order. Stored in this browser; applying it to the real panels is
// ED-OGL-5, which fills the ids in panel-ids.ts. Until then this only records the choice. "Rad" is always on.

export const PANELS_KEY = "ductura.editor.panels.v1";
export const ALWAYS_ON = "work";

export type Device = "desktop" | "mobile";
export type Slot = 0 | 1 | 2;
export type SlotLayout = { readonly left: readonly string[]; readonly right: readonly string[] };
export type DeviceLayout = { readonly active: Slot; readonly slots: readonly [SlotLayout, SlotLayout, SlotLayout] };
export type PanelsState = { readonly desktop: DeviceLayout; readonly mobile: DeviceLayout };

/** The panels that exist, per side; ED-OGL-5 supplies them (panel-ids.ts). */
export type PanelCatalog = { readonly left: readonly string[]; readonly right: readonly string[] };

/** The three starting layouts, built from what exists: writing keeps the right side short, review keeps everything. */
export function presetsFor(catalog: PanelCatalog): readonly [SlotLayout, SlotLayout, SlotLayout] {
  const keep = (ids: readonly string[], wanted: readonly string[]) => ids.filter((id) => wanted.includes(id));
  return [
    { left: keep(catalog.left, ["progress", "thread"]), right: keep(catalog.right, [ALWAYS_ON, "comments"]) },
    { left: keep(catalog.left, ["figures", "stash", "thread"]), right: keep(catalog.right, [ALWAYS_ON, "sources", "comments"]) },
    { left: [...catalog.left], right: [...catalog.right] },
  ];
}

export function defaultState(catalog: PanelCatalog): PanelsState {
  const slots = presetsFor(catalog);
  return { desktop: { active: 0, slots }, mobile: { active: 0, slots } };
}

const isSlot = (v: unknown): v is Slot => v === 0 || v === 1 || v === 2;

/** Only ids that exist are kept, each once, in the stored order; "Rad" is always on the right. */
function cleanSide(value: unknown, known: readonly string[], always: boolean): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of Array.isArray(value) ? value : []) {
    if (typeof id === "string" && known.includes(id) && !seen.has(id)) { seen.add(id); out.push(id); }
  }
  if (always && known.includes(ALWAYS_ON) && !seen.has(ALWAYS_ON)) out.unshift(ALWAYS_ON);
  return out;
}

function cleanSlot(value: unknown, catalog: PanelCatalog, fallback: SlotLayout): SlotLayout {
  if (typeof value !== "object" || value === null) return fallback;
  const v = value as Record<string, unknown>;
  return { left: cleanSide(v.left, catalog.left, false), right: cleanSide(v.right, catalog.right, true) };
}

function cleanDevice(value: unknown, catalog: PanelCatalog, fallback: DeviceLayout): DeviceLayout {
  if (typeof value !== "object" || value === null) return fallback;
  const v = value as Record<string, unknown>;
  const slots = [0, 1, 2].map((i) => cleanSlot(v[String(i)] ?? (Array.isArray(v.slots) ? v.slots[i] : undefined), catalog, fallback.slots[i] as SlotLayout));
  return { active: isSlot(v.active) ? v.active : 0, slots: slots as unknown as DeviceLayout["slots"] };
}

/** Reads what was stored; anything unknown is dropped, a damaged value gives the defaults. */
export function parseState(raw: string | null, catalog: PanelCatalog): PanelsState {
  const base = defaultState(catalog);
  if (raw === null) return base;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    return { desktop: cleanDevice(v.desktop, catalog, base.desktop), mobile: cleanDevice(v.mobile, catalog, base.mobile) };
  } catch {
    return base;
  }
}

export const serialize = (s: PanelsState): string =>
  JSON.stringify({ desktop: pack(s.desktop), mobile: pack(s.mobile) });

const pack = (d: DeviceLayout) => ({ active: d.active, 0: d.slots[0], 1: d.slots[1], 2: d.slots[2] });

/** Turns a panel on or off in one layout; "Rad" cannot be turned off. */
export function setPanel(state: PanelsState, device: Device, slot: Slot, side: "left" | "right", id: string, on: boolean, catalog: PanelCatalog): PanelsState {
  if (id === ALWAYS_ON && !on) return state;
  const layout = state[device].slots[slot];
  const known = catalog[side];
  if (!known.includes(id)) return state;
  const current = layout[side];
  const next = on ? (current.includes(id) ? current : [...current, id]) : current.filter((x) => x !== id);
  return withSlot(state, device, slot, { ...layout, [side]: next });
}

/** Moves a panel one place up (-1) or down (1) within its side. */
export function movePanel(state: PanelsState, device: Device, slot: Slot, side: "left" | "right", id: string, direction: -1 | 1): PanelsState {
  const layout = state[device].slots[slot];
  const list = [...layout[side]];
  const at = list.indexOf(id);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= list.length) return state;
  [list[at], list[to]] = [list[to] as string, list[at] as string];
  return withSlot(state, device, slot, { ...layout, [side]: list });
}

export function chooseSlot(state: PanelsState, device: Device, slot: Slot): PanelsState {
  return { ...state, [device]: { ...state[device], active: slot } };
}

/** "Vrati početno" for one device: its layouts go back to the presets. */
export function resetDevice(state: PanelsState, device: Device, catalog: PanelCatalog): PanelsState {
  return { ...state, [device]: defaultState(catalog)[device] };
}

function withSlot(state: PanelsState, device: Device, slot: Slot, layout: SlotLayout): PanelsState {
  const slots = state[device].slots.map((s, i) => (i === slot ? layout : s)) as unknown as DeviceLayout["slots"];
  return { ...state, [device]: { ...state[device], slots } };
}

export function loadPanels(catalog: PanelCatalog, storage: Pick<Storage, "getItem"> | null = safeStorage()): PanelsState {
  try {
    return parseState(storage?.getItem(PANELS_KEY) ?? null, catalog);
  } catch {
    return defaultState(catalog);
  }
}

export function savePanels(state: PanelsState, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(PANELS_KEY, serialize(state));
    // A mounted editor re-reads the choice (layout-prefs/panels-choice.ts).
    if (typeof window !== "undefined") window.dispatchEvent(new Event("ductura:panels-changed"));
  } catch {
    // Blocked storage: the choice holds for this visit only.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
