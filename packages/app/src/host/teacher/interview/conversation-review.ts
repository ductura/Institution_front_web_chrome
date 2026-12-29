// Local simulation of SRV displayDecision for one pinned institution, rule,
// version and open view. Its result has no scope or freshness proof. Only
// a future authorised host can bind and expire it. No network decoder here.
type Status = "approved" | "paused" | "withdrawn" | "hidden";
const described = (value: unknown) => typeof value === "string" && /[\p{L}\p{N}]/u.test(value);

function statusOf(version: number, decision: unknown): Status {
  if (!Number.isSafeInteger(version) || version < 1 || !decision || typeof decision !== "object") return "hidden";
  const item = decision as Record<string, unknown>;
  const fields = item.kind === "approved" ? ["kind", "version", "notice", "card"] : ["kind", "version", "notice"];
  if (Object.keys(item).length !== fields.length || !fields.every(key => Object.hasOwn(item, key)) ||
    item.version !== version || !described(item.notice)) return "hidden";
  if (item.kind === "approved" && described(item.card)) return "approved";
  if (item.kind === "paused" || item.kind === "withdrawn") return item.kind;
  return "hidden";
}

// A report cannot decide anything here. Use only a reviewed projection.
// Losing the decision closes this instance. Never refresh it into another
// version or revive the old read after a pause.
export function conversationReview(version: number, initial: unknown) {
  const view = new AbortController();
  const listeners = new Set<() => void>();
  let status = statusOf(version, initial);
  if (status !== "approved") view.abort();
  return {
    signal: view.signal,
    snapshot: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    update(decision: unknown) {
      const next = statusOf(version, decision);
      if (next === status || status === "hidden") return;
      if (status === "withdrawn" && next !== "hidden") return;
      if (status === "paused" && next === "approved") return;
      status = next;
      view.abort();
      listeners.forEach(listener => listener());
    },
  };
}

export type ConversationReview = ReturnType<typeof conversationReview>;
