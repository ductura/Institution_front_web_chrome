import { levelOfShare, type Tone } from "@ductura/ui";

import { levelWord } from "../level-words.hr";
import { overviewMessages as t } from "./messages.hr";
import type { Overview, Part } from "./read";

const fill = (text: string, count: number | string) => text.replace("{count}", String(count));
const whole = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 0 });
const clock = new Intl.DateTimeFormat("hr-HR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zagreb" });

type Data<K extends keyof Overview> = Extract<Overview[K], { kind: "ready" }>["data"];

/** What one tile of the home's top row says: the headline, one line under it, and the state when the value has one. */
export type Tile = { readonly value: string; readonly detail?: string; readonly tone?: Tone; readonly state?: string };

/** What the health tile says in a sentence: the server's own state first, then the parts not in order, else "all in order". */
export function healthLine(data: Data<"health">): { text: string; bad: boolean } {
  if (data.notReady !== null) return { text: data.notReady === "draining" ? t.health.draining : t.health.notReady, bad: true };
  if (data.problems > 0) return { text: fill(t.health.problems, data.problems), bad: true };
  // Parts never checked keep the line from saying "all in order".
  return data.unchecked > 0 ? { text: fill(t.health.unchecked, data.unchecked), bad: false } : { text: t.health.ok, bad: false };
}

export function eventsLine(data: { count: number; more: boolean }): string {
  if (data.count === 0) return t.events.none;
  return fill(data.more ? t.events.countMore : t.events.count, data.count);
}

/** The number of parts not in order; a server that is not ready or is shutting down is critical whatever the count. */
export function healthTile(data: Data<"health">): Tile {
  const unchecked = data.problems === 0 && data.notReady === null && data.unchecked > 0;
  const tone: Tone = data.notReady !== null ? "critical" : data.problems > 0 ? "high" : unchecked ? "medium" : "ok";
  const state = data.notReady === "draining" ? t.health.stateDraining : data.notReady !== null ? t.health.stateNotReady : data.problems > 0 ? t.health.stateProblems : unchecked ? t.health.stateUnchecked : t.health.stateOk;
  return { value: whole.format(data.problems), detail: unchecked ? fill(t.health.uncheckedDetail, data.unchecked) : t.health.detail, tone, state };
}

/** The live sessions of the scope; the count of institutions only where the scope has more than one. */
export function sessionsTile(data: Data<"sessions">, scope: "all" | "institution"): Tile {
  return { value: whole.format(data.total), detail: scope === "all" ? fill(t.sessions.institutions, data.institutions) : undefined };
}

/** A cut list is "at least", never an exact count; the time of the newest event, never what it was. */
export function eventsTile(data: Data<"events">): Tile {
  const value = data.more ? fill(t.events.atLeast, whole.format(data.count)) : whole.format(data.count);
  return { value, detail: data.last === null ? t.events.none : t.events.last.replace("{time}", clock.format(new Date(data.last))) };
}

/** The processor's share with its state; the memory's share on the line under it. */
export function loadTile(data: Data<"load">): Tile {
  const tone = levelOfShare(data.cpuPercent);
  return {
    value: data.cpuPercent === null ? t.none : fill(t.load.percent, whole.format(data.cpuPercent)),
    detail: data.memoryPercent === null ? undefined : fill(t.load.memory, whole.format(data.memoryPercent)),
    tone,
    state: levelWord(tone),
  };
}

/** A part that could not be read says so in its own tile, with no number. */
export function tileOf<T>(part: Part<T>, ready: (data: T) => Tile): Tile {
  if (part.kind === "ready") return ready(part.data);
  return { value: t.none, detail: part.kind === "denied" ? t.denied : t.unavailable };
}
