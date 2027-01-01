import { useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { TASKS_KEY_PREFIX } from "./desk-extras";
import { modes, type Options } from "./task-options";

export type Device = "mobitel" | "tablet" | "računalo";
export type Scope = "screen" | "global" | Device;
type Layout = Pick<Options, "mode" | "size" | "tile" | "strip">;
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

export function layoutOf(value: Options): Layout {
  return { mode: value.mode, size: value.size ?? "", tile: value.tile ?? "", strip: value.strip ?? "" };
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
        mode: row.mode,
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
