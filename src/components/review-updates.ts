/** Read collaboration lists only while the work is visible. The server remains the source of truth. */
export const REVIEW_REFRESH_MS = 5_000;
const MAX_RETRY_MS = 60_000;

export function watchReviewUpdates<T extends { kind: string }>({
  current, read, receive, automatic = true, initial = true, intervalMs = REVIEW_REFRESH_MS,
}: {
  current: () => boolean;
  read: (valid: () => boolean) => Promise<T>;
  receive: (result: T | { kind: "unavailable" } | { kind: "signedOut" }) => void;
  automatic?: boolean;
  initial?: boolean;
  intervalMs?: number;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let denied = false;
  let pending = false;
  let repeat = false;
  let interval = intervalMs;
  const valid = () => !closed && current();

  async function refresh() {
    clearTimeout(timer);
    if (closed) return;
    if (!current()) { denied = true; receive({ kind: "signedOut" }); return; }
    // A confirmed local write can race an earlier background read. Queue a single fresh read.
    if (pending) { repeat = true; return; }
    pending = true;
    let result: T | { kind: "unavailable" };
    try { result = await read(valid); } catch { result = { kind: "unavailable" }; }
    pending = false;
    if (closed) return;
    if (!current()) { denied = true; receive({ kind: "signedOut" }); return; }
    denied = result.kind === "forbidden" || result.kind === "signedOut";
    if (repeat && !denied) { repeat = false; void refresh(); return; }
    repeat = false;
    receive(result);
    interval = result.kind === "unavailable" ? Math.min(MAX_RETRY_MS, interval * 2) : intervalMs;
    if (automatic && !denied && !document.hidden) timer = setTimeout(resume, interval);
  }
  function resume() {
    clearTimeout(timer);
    if (!document.hidden && !denied && !pending) void refresh();
  }
  if (automatic) {
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
  }
  if (initial && (!automatic || !document.hidden)) void refresh();
  else if (automatic && !document.hidden) timer = setTimeout(resume, interval);
  return {
    refresh,
    stop() {
      closed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    },
  };
}
