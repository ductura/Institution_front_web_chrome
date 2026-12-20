import type { SessionMark } from "@/client/session-marks";
import type { ResponseDraft } from "./StudentResponse";
import type { Read } from "./model";
import type { commentsPort } from "./port";

export type PanelSnapshot = {
  key: string;
  load: Read | { kind: "loading" };
  anchorOf: ReturnType<typeof commentsPort>["anchorOf"];
  refresh: () => void;
  onSessionEnd: () => void;
};

export const feedKey = (documentId: string, session: SessionMark | null) =>
  JSON.stringify([documentId, session?.tag, session?.at]);

// One per mounted work page. Only the live panel publishes, including the list
// after a confirmed write. Removing it releases the snapshot and resumes card polling.
export function studentFeed() {
  let snapshot: PanelSnapshot | null = null;
  // Private to this work page. Never publish unsent text to comment marks or persist it in storage.
  let drafts: { key: string; values: Record<string, ResponseDraft> } | null = null;
  const listeners = new Set<() => void>();
  return {
    snapshot: () => snapshot,
    readReplies: (key: string) => drafts?.key === key ? drafts.values : {},
    keepReplies(key: string, values: Record<string, ResponseDraft>) { drafts = { key, values }; },
    clearReplies() { drafts = null; },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    publish(value: PanelSnapshot | null) {
      snapshot = value;
      const notify = () => listeners.forEach((listener) => listener());
      // Let both hosts finish a session change before resuming standalone polling.
      if (value) notify();
      else queueMicrotask(() => { if (!snapshot) notify(); });
    },
  };
}

export type StudentFeed = ReturnType<typeof studentFeed>;
