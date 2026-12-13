/**
 * WEB-TRAG-DEV: the "input trace" of the editor, the same record as LAB-TRAG-ALAT (Lab shared/input-trace.ts): the
 * timing, key press length, Shift and trusted flag of typing, read in the browser console of a development build.
 * It never keeps which character was typed (a character key is only 'char' or 'upper', an input only its length),
 * never prints the text of the work and sends nothing anywhere: no network primitive, no storage.
 * It records only after `start()`.
 */

/** What kind of key went down. A character key is only 'char' or 'upper'; the character itself is not kept. */
export type KeyClass = "char" | "upper" | "Shift" | "Backspace" | "Enter" | "other";

export type TraceEvent =
  | "keydown" | "keyup" | "beforeinput" | "input" | "paste" | "compositionstart" | "compositionend" | "mousemove" | "mousedown";

export const TRACE_EVENTS: readonly TraceEvent[] = [
  "keydown", "keyup", "beforeinput", "input", "paste", "compositionstart", "compositionend", "mousemove", "mousedown",
];

/** One row; the shape is the one of LAB-TRAG-ALAT, so a Lab trace and an editor trace can be compared. */
export interface InputTraceRow {
  /** Milliseconds since the trace started. */
  t: number;
  ev: TraceEvent;
  trusted: boolean;
  keyClass?: KeyClass;
  shift?: boolean;
  caps?: boolean;
  /** On keydown: an auto-repeat of a held key. */
  repeat?: boolean;
  /** On keydown and input: milliseconds since the previous event of the same kind. */
  gapMs?: number;
  /** On input: the class of the key pressed just before it, or 'none'. */
  afterKey?: KeyClass | "none";
  /** On keyup: how long the key was held. */
  holdMs?: number;
  inputType?: string;
  /** On input: the number of inserted characters, never the characters. */
  len?: number;
}

export interface InputTraceSummary {
  chars: number;
  keydowns: number;
  untrusted: number;
  /** Gaps between consecutive key presses. Null when there are fewer than two. */
  minGapMs: number | null;
  medianGapMs: number | null;
  /** Share (0 to 1) of key presses held for at most 2 ms. Null when no hold was measured. */
  instantHoldShare: number | null;
  /** Upper-case characters typed with neither Shift nor Caps Lock. */
  upperWithoutShift: number;
  /** Text inserted with no key press before it (script, dictation, on-screen keyboard). */
  inputsWithoutKey: number;
  pastes: number;
  mouseMovesBeforeFirstKey: number;
}

export function keyClassOf(key: string): KeyClass {
  if (key === "Shift" || key === "Backspace" || key === "Enter") return key;
  if (key.length !== 1) return "other";
  return key !== key.toLowerCase() && key === key.toUpperCase() ? "upper" : "char";
}

/** Describes a trace; it gives no verdict. */
export function summarizeInputTrace(rows: readonly InputTraceRow[]): InputTraceSummary {
  const downs = rows.filter((r) => r.ev === "keydown");
  const typing = downs.filter((r) => r.keyClass !== "Shift" && !r.repeat);
  const gaps = typing.slice(1).map((r, i) => r.t - (typing[i]?.t ?? r.t)).sort((a, b) => a - b);
  const holds = rows.filter((r) => r.ev === "keyup" && typeof r.holdMs === "number" && r.keyClass !== "Shift").map((r) => r.holdMs ?? 0);
  let inputsWithoutKey = 0;
  let keySinceInput = false;
  let mouseMovesBeforeFirstKey = 0;
  let sawKey = false;
  for (const r of rows) {
    if (r.ev === "keydown") { keySinceInput = true; sawKey = true; }
    if (r.ev === "mousemove" && !sawKey) mouseMovesBeforeFirstKey += 1;
    if (r.ev === "input") {
      if (!keySinceInput && String(r.inputType ?? "").startsWith("insert") && r.inputType !== "insertFromPaste") inputsWithoutKey += 1;
      keySinceInput = false;
    }
  }
  return {
    chars: rows.filter((r) => r.ev === "input").reduce((n, r) => n + (r.len ?? 0), 0),
    keydowns: downs.length,
    untrusted: rows.filter((r) => !r.trusted).length,
    minGapMs: gaps[0] ?? null,
    medianGapMs: gaps[Math.floor(gaps.length / 2)] ?? null,
    instantHoldShare: holds.length ? holds.filter((h) => h <= 2).length / holds.length : null,
    upperWithoutShift: downs.filter((r) => r.keyClass === "upper" && !r.shift && !r.caps).length,
    inputsWithoutKey,
    pastes: rows.filter((r) => r.ev === "paste").length,
    mouseMovesBeforeFirstKey,
  };
}

export interface InputTrace {
  start(): string;
  stop(): InputTraceSummary;
  sazetak(): InputTraceSummary;
  izvoz(): string;
  /** Takes the listeners off the target. */
  dispose(): void;
}

export interface InputTraceDeps {
  now?: () => number;
  /** Receives one row per event, as it is recorded. Default: the browser console. */
  log?: (row: InputTraceRow) => void;
  webdriver?: () => boolean;
  startedMessage: string;
}

/** Listens on `target` (capture) and keeps rows only between `start()` and `stop()`. */
export function createInputTrace(target: EventTarget, deps: InputTraceDeps): InputTrace {
  const now = deps.now ?? (() => performance.now());
  const log = deps.log ?? ((row: InputTraceRow) => console.log("[trag]", JSON.stringify(row)));
  let rows: InputTraceRow[] = [];
  let on = false;
  let t0 = 0;
  let held = new Map<string, number>();
  let lastDown: number | null = null;
  let lastInput: number | null = null;
  let lastKey: KeyClass | "none" = "none";
  let sawKey = false;

  const record = (raw: Event) => {
    if (!on) return;
    const e = raw as KeyboardEvent & InputEvent;
    const at = now();
    const row: InputTraceRow = { t: Math.round(at - t0), ev: e.type as TraceEvent, trusted: e.isTrusted };
    if (e.type === "keydown" || e.type === "keyup") {
      row.keyClass = keyClassOf(String(e.key ?? ""));
      row.shift = !!e.shiftKey;
      row.caps = !!(e.getModifierState && e.getModifierState("CapsLock"));
      const id = e.code || e.key;
      if (e.type === "keydown") {
        sawKey = true;
        lastKey = row.keyClass;
        if (e.repeat) row.repeat = true;
        if (lastDown !== null) row.gapMs = Math.round(at - lastDown);
        lastDown = at;
        if (!held.has(id)) held.set(id, at);
      } else if (held.has(id)) {
        row.holdMs = Math.round(at - (held.get(id) as number));
        held.delete(id);
      }
    }
    if (e.type === "beforeinput" || e.type === "input") {
      row.inputType = String(e.inputType ?? "");
      // Only the length of what was inserted is kept, never the characters.
      row.len = String(e.data ?? "").length;
    }
    if (e.type === "input") {
      row.afterKey = lastKey;
      lastKey = "none";
      if (lastInput !== null) row.gapMs = Math.round(at - lastInput);
      lastInput = at;
    }
    if (e.type === "mousemove" && sawKey) return;
    rows.push(row);
    if (e.type !== "mousemove") log(row);
  };

  for (const name of TRACE_EVENTS) target.addEventListener(name, record, true);

  return {
    start() {
      rows = [];
      held = new Map();
      lastDown = null;
      lastInput = null;
      lastKey = "none";
      sawKey = false;
      t0 = now();
      on = true;
      return deps.startedMessage;
    },
    stop() { on = false; return summarizeInputTrace(rows); },
    sazetak() { return summarizeInputTrace(rows); },
    izvoz() { return JSON.stringify({ webdriver: (deps.webdriver ?? (() => globalThis.navigator?.webdriver === true))(), sazetak: summarizeInputTrace(rows), redci: rows }); },
    dispose() { on = false; for (const name of TRACE_EVENTS) target.removeEventListener(name, record, true); },
  };
}
