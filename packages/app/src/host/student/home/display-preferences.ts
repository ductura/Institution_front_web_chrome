import { useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { TASKS_KEY_PREFIX } from "./desk-extras";
import { modes, type Options, type ListSettings } from "./task-options";

export type Device = "mobitel" | "tablet" | "računalo";
export type Scope = "screen" | "global" | Device;
type Layout = Pick<Options, "mode" | "size" | "tile" | "strip" | "ratio" | "layout" | "quick" | "paper">;
export type Defaults = Partial<Record<Scope, Layout>>;
const scopes: Scope[] = ["global", "screen", "mobitel", "tablet", "računalo"];
const key = (who: string) => TASKS_KEY_PREFIX + "layout:" + who;
const changed = new EventTarget();

function subscribe(notify: () => void) {
  changed.addEventListener("change", notify);
  window.addEventListener("storage", notify);
  window.addEventListener("resize", notify);
  const stop = subscribePagePerson(notify);
  return () => {
    stop();
    changed.removeEventListener("change", notify);
    window.removeEventListener("storage", notify);
    window.removeEventListener("resize", notify);
  };
}
export function device(): Device {
  return typeof window === "undefined" || window.innerWidth >= 1100 ? "računalo" : window.innerWidth < 760 ? "mobitel" : "tablet";
}
export const useDevice = () => useSyncExternalStore(subscribe, device, ():Device => "računalo");

function extraSettings(value: Pick<Options, "layout" | "ratio" | "quick" | "paper">) {
  const { layout, ratio } = value;
  const result: Pick<Options, "layout" | "ratio" | "quick" | "paper"> = {};
  if (value.quick === "left" || value.quick === "right" || value.quick === "off") result.quick = value.quick;
  if (value.paper === "small" || value.paper === "large" || value.paper === "off") result.paper = value.paper;
  if (typeof ratio === "number" && ratio >= 30 && ratio <= 70) result.ratio = Math.round(ratio);
  if (!layout || typeof layout !== "object") return result;
  const clean: ListSettings = {};
  for (const key of ["tasks","drafts"] as const) {
    const fields = layout[key];
    if (Array.isArray(fields)) clean[key] = [...new Set(fields.filter(name =>
      ["course","status","progress","due","words","edited"].includes(name)))];
  }
  for (const key of ["phone","full","draftPhone","draftFull"] as const) {
    const table = layout[key];
    if (!table || typeof table !== "object") continue;
    const columns = Array.isArray(table.columns) ? [...new Set(table.columns.filter(id => Number.isInteger(id) && id > 0 && id < 8))] : [];
    const widths = Array.isArray(table.widths) ? table.widths.slice(0,8).map(x => x === .75 || x === 1.3 ? x : 1) : [];
    clean[key] = { ...(columns.length && { columns }), ...(widths.length && { widths }) };
  }
  if (Object.keys(clean).length) result.layout = clean;
  return result;
}

export function layoutOf(value: Options): Layout {
  return { quick: undefined, paper: undefined, ratio: undefined, layout: undefined, mode: value.mode, size: value.size ?? "", tile: value.tile ?? "", strip: value.strip ?? "", ...extraSettings(value) };
}

export function readDefaults(who: string): Defaults {
  if (pagePerson() !== who) return {};
  const data: Defaults = {};
  try {
    const saved = JSON.parse(localStorage.getItem(key(who)) ?? "{}");
    for (const scope of scopes) {
      const row = saved?.[scope];
      if (!row || !modes.includes(row.mode)) continue;
      if (scope === "global") {
        if (row.mode !== "Kalendar") data.global = { mode: row.mode };
        continue;
      }
      data[scope] = {
        ...extraSettings(row), mode: row.mode,
        size: ["Zbijeno", "Prostrano"].includes(row.size) ? row.size : "",
        tile: ["Mala", "Velika"].includes(row.tile) ? row.tile : "",
        strip: ["Tjedan", "Mjesec", "Vremenska crta", "Sakrij"].includes(row.strip) ? row.strip : "",
      };
    }
  } catch { /* Corrupt or blocked storage cannot override the default. */ }
  return data;
}

export function resolveLayout(data: Defaults, target: Device): Layout {
  return data[target] ?? data.screen ?? data.global ?? { mode: "Popis" };
}

export function writeDefaults(who: string, before: Defaults, after: Defaults) {
  if (pagePerson() !== who || JSON.stringify(readDefaults(who)) !== JSON.stringify(before)) return false;
  try {
    localStorage.setItem(key(who), JSON.stringify(after));
    changed.dispatchEvent(new Event("change"));
    return true;
  } catch { return false; }
}

// The shared student lists support three layouts. Page-specific table and split views fall back to a list.
function commonLayout() {
  const who = pagePerson();
  const mode = who && readDefaults(who).global?.mode;
  return mode === "Mreža" || mode === "Kompaktno" ? mode : "Popis";
}
export const useStudentListLayout = () => useSyncExternalStore(subscribe, commonLayout, () => "Popis");
