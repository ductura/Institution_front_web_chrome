import { useCallback, useEffect, useRef, useState } from "react";

type Read<T> = { ok: true; body: T } | { ok: false; status: number };

export type MentorAccess = {
  documentId: string;
  current: () => boolean;
  onSessionEnd: () => void;
};

export function useMentorRead<T>(
  read: (documentId: string) => Promise<Read<T>>, { documentId, current, onSessionEnd }: MentorAccess,
) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "notFound">("loading");
  const [attempt, setAttempt] = useState(0);

  // Only the newest read may answer: a slower, older one would bring back what has changed since.
  const turn = useRef(0);
  const reading = useRef(false);

  const load = useCallback(async (quiet: boolean) => {
    if (!current()) return;
    const mine = ++turn.current;
    reading.current = true;
    const result = await read(documentId).catch(() => ({ ok: false, status: 0 } as const));
    if (mine !== turn.current) return;
    reading.current = false;
    if (!current()) return;
    if (result.ok) {
      setData(result.body);
      setStatus("ready");
    } else if (result.status === 401) {
      onSessionEnd();
    } else {
      const failed = result.status === 404 ? "notFound" : "unavailable";
      setStatus((now) => quiet && now === "ready" ? now : failed);
    }
  }, [read, documentId, current, onSessionEnd]);

  useEffect(() => {
    void load(false);
    return () => { turn.current += 1; };
  }, [load, attempt]);

  /** Reads again behind what is shown: no "loading", and a failed read keeps the list and any open form. */
  const refresh = useCallback(() => { void load(true); }, [load]);

  /** After a save shown with `setData`: a read already on its way may be older than the save, so it is asked again. */
  const saved = useCallback(() => { if (reading.current) void load(true); }, [load]);

  return {
    data, setData, status, refresh, saved,
    retry: () => {
      setStatus("loading");
      setAttempt((count) => count + 1);
    },
  };
}
