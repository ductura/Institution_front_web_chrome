// ED-STUD-OTVORI-ZADNJE: where the student last wrote, kept ONLY on this device (localStorage, one key per work).
// Nothing here reaches the server, the evidence or the input trace; it is a convenience, so every failure is silent.

export type ResumePosition = { head: number; scroll: number };

export type ResumeStorage = Pick<Storage, "getItem" | "setItem">;

export const RESUME_THROTTLE_MS = 400;

export const resumeKey = (workId: string): string => `ductura:resume-position:${workId}`;

const whole = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function readResume(storage: ResumeStorage | null, workId: string): ResumePosition | null {
  if (!storage || !workId) return null;
  try {
    const raw = storage.getItem(resumeKey(workId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ResumePosition> | null;
    if (!value || !whole(value.head) || !whole(value.scroll)) return null;
    return { head: Math.floor(value.head), scroll: Math.floor(value.scroll) };
  } catch { return null; }
}

export function writeResume(storage: ResumeStorage | null, workId: string, position: ResumePosition): void {
  if (!storage || !workId) return;
  try { storage.setItem(resumeKey(workId), JSON.stringify(position)); } catch { /* full or blocked storage: nothing is remembered */ }
}

/** A remembered caret, kept inside the text that exists now (1 is the start of the first block; the end is `docSize - 1`). */
export function clampHead(head: number, docSize: number): number {
  return Math.max(1, Math.min(head, Math.max(1, docSize - 1)));
}

/** A remembered scroll offset, kept inside what the sheet can scroll now. */
export function clampScroll(scroll: number, maxScroll: number): number {
  return Math.max(0, Math.min(scroll, Math.max(0, maxScroll)));
}

/** Runs `run` at most once per `ms`, with the latest call winning; `flush` runs a pending call now, `cancel` drops it. */
export function throttleTrailing(run: () => void, ms: number): { call: () => void; flush: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const fire = () => { timer = null; run(); };
  return {
    call: () => { if (timer === null) timer = setTimeout(fire, ms); },
    flush: () => { if (timer !== null) { clearTimeout(timer); fire(); } },
    cancel: () => { if (timer !== null) { clearTimeout(timer); timer = null; } },
  };
}
