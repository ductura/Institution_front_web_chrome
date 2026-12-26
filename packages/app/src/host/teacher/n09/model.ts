import { zagrebWall } from "@/lib/i18n/zagreb";
import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { EvidenceSourceV2 } from "@/domain/forensics/evidence-segment-v2";
import { sourceLabel } from "@/components/replay/replay-view";
import { n09Messages as m } from "./messages.hr";

// ED-REPRODUKCIJA-VIDEO: the record keeps every key as a change, so playback moves like a video, key by key.
export const MODES = ["smart", "steady", "brief"] as const;
export type PlaybackMode = (typeof MODES)[number];

export const SPEEDS = [0.5, 1, 2, 4, 8, 16, 32, 64, 128] as const;
export type Speed = (typeof SPEEDS)[number];
export const DEFAULT_SPEED: Speed = 2;
/** The four speeds the bar goes through and the settings offer, as in the prototype; the others are under "Ostalo". */
export const BAR_SPEEDS = [1, 2, 4, 8] as const satisfies readonly Speed[];
/** The next speed of the bar: the first one faster than this, and 1 again after the last. */
export const nextSpeed = (speed: Speed): Speed => BAR_SPEEDS.find((s) => s > speed) ?? 1;

/**
 * The record carries no time per change (an event has none, D-24, D-56), so the "real time" mode is not offered here;
 * it exists in the Timeline of @ductura/ui and appears only for a record that carries one time per change.
 */
export const realTimeOffered = false;

/** Milliseconds between two changes while playing: one key at a time, as it was written. */
export const stepDelay = (speed: Speed): number => 120 / speed;

export const speedLabel = (speed: Speed): string => `${String(speed).replace(".", ",")}×`;
export const parseSpeed = (value: string): Speed => SPEEDS.find((s) => String(s) === value) ?? DEFAULT_SPEED;

/** The source as the prototype names it; sources it has no word for keep the app's own wording. */
export function sourceTag(source: EvidenceSourceV2, pasteExternal?: ReplayPlayerChange["pasteExternal"]): { text: string; typed: boolean } {
  if (source === "editor") return { text: m.sourceTyped, typed: true };
  if (source === "paste") return { text: pasteExternal ? m.sourcePastedFrom[pasteExternal] : m.sourcePasted, typed: false };
  return { text: sourceLabel(source), typed: false };
}

/** Steps a reader moves through: change numbers from 1 (the prototype has no empty start). */
export const playable = (steps: readonly number[]): number[] => steps.filter((s) => s >= 1);

/** The change after `at` among `steps`, or null at the end. */
export const followingStep = (steps: readonly number[], at: number): number | null => steps.find((s) => s > at) ?? null;

/** The change before `at`, or null at the start. */
export const precedingStep = (steps: readonly number[], at: number): number | null => [...steps].reverse().find((s) => s < at) ?? null;

export type KeyAction =
  | "toggle" | "previous" | "next" | "first" | "last"
  | "previousMark" | "nextMark" | "restart" | "search" | "bookmark" | "textOnly" | "help" | "paragraph";

type KeyTarget = { tagName: string; closest?: (selector: string) => unknown };

/** A paragraph of the sheet: Enter on it asks for that paragraph's changes. */
export const PARAGRAPH_SELECTOR = "[data-node-id]";

/**
 * The reader's shortcuts inside the player (as in the prototype): Space starts and stops, the arrows move one change, Shift with
 * the arrows moves to the previous or next mark, Home and End go to the first and the last change, R starts again, / searches,
 * B adds a bookmark, F shows the text only, ? opens the help, Enter on a paragraph opens its changes.
 * A field that uses the key itself (the slider, the selects, a text box) keeps it, and a button keeps Space and Enter (they click it).
 * Ctrl, Alt and Meta are never taken. Shift only counts with the arrows; for a letter or a sign it is how the layout types it
 * (? and, on a Croatian keyboard, / need it).
 */
export function keyAction(key: string, target: KeyTarget, mods: { ctrl?: boolean; alt?: boolean; meta?: boolean; shift?: boolean } = {}): KeyAction | null {
  if (mods.ctrl === true || mods.alt === true || mods.meta === true) return null;
  // A card's title that opens it (summary) takes the keys a button takes: Space and Enter open the card.
  const raw = target.tagName.toUpperCase();
  const tag = raw === "SUMMARY" ? "BUTTON" : raw;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return null;
  if ((target as { isContentEditable?: boolean }).isContentEditable === true) return null;
  const shift = mods.shift === true;
  if (key === "ArrowLeft") return shift ? "previousMark" : "previous";
  if (key === "ArrowRight") return shift ? "nextMark" : "next";
  if (shift && (key === "Home" || key === "End" || key === " " || key === "Spacebar")) return null;
  if ((key === " " || key === "Spacebar") && tag !== "BUTTON") return "toggle";
  if (key === "Home") return "first";
  if (key === "End") return "last";
  if (key === "Enter") return tag !== "BUTTON" && target.closest?.(PARAGRAPH_SELECTOR) ? "paragraph" : null;
  switch (key.toLowerCase()) {
    case "r": return "restart";
    case "/": return "search";
    case "b": return "bookmark";
    case "f": return "textOnly";
    case "?": return "help";
    default: return null;
  }
}
/** A session as the player moves in it: the changes it holds (`first` to `last`, numbered from 1) and its server minutes. */
export type SessionSpan = { number: number; first: number; last: number; startedAt: string; endedAt: string };

/**
 * The sessions that hold at least one change. A session is a range of segments; a change belongs to the session that holds its segment.
 * A session with no change (a segment with no step) cannot be jumped to and is left out; the numbers keep the record's own.
 */
export function sessionSpans(sessions: readonly ReplaySession[], changes: readonly Pick<ReplayPlayerChange, "index" | "segment">[]): SessionSpan[] {
  const spans: SessionSpan[] = [];
  for (const s of sessions) {
    const mine = changes.filter((c) => c.segment >= s.firstIndex && c.segment <= s.lastIndex);
    if (mine.length > 0) spans.push({ number: s.number, first: mine[0]!.index, last: mine[mine.length - 1]!.index, startedAt: s.startedAt, endedAt: s.endedAt });
  }
  return spans;
}

/** Automatic playback must visit a gap even when a selection skips its first checked change. */
export function stepsIn(steps: readonly number[], span: SessionSpan | null, gaps: readonly { beforeIndex: number }[] = []): number[] {
  const path = span === null ? [...steps] : steps.filter((s) => s >= span.first && s <= span.last);
  const first = path[0], last = path.at(-1);
  if (!gaps.length || first === undefined || last === undefined || last - first + 1 === path.length) return path;
  const stops = gaps.flatMap(({ beforeIndex }) => first < beforeIndex && beforeIndex < last ? [beforeIndex] : []);
  return [...new Set([...path, ...stops])].sort((a, b) => a - b);
}

/** The session that holds change `at`, or null. */
export const sessionAt = (spans: readonly SessionSpan[], at: number): SessionSpan | null => spans.find((s) => at >= s.first && at <= s.last) ?? null;

const MINUTE_MS = 60_000;

/** Whole minutes between the first and the last segment of the session as the server took them; `null` when under one minute. */
export function sessionMinutes(span: Pick<SessionSpan, "startedAt" | "endedAt">): number | null {
  const minutes = Math.round((Date.parse(span.endedAt) - Date.parse(span.startedAt)) / MINUTE_MS);
  return minutes >= 1 ? minutes : null;
}

/** "14. 10. 2026." in the same calendar as the columns and weeks. */
export function sessionDate(iso: string): string {
  return `${sessionDay(iso)} ${zagrebWall(Date.parse(iso)).year}.`;
}

/** "14. 10.", for a place where every date is of one year. */
export function sessionDay(iso: string): string {
  const d = zagrebWall(Date.parse(iso));
  return `${d.day}. ${d.month}.`;
}
