import { StepAccess } from "../StepExplanation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { listComments, type CommentThread } from "@/client/comments";
import type { ReplaySession } from "@/client/replay";
import { SessionNotes } from "../SessionNotes";

// Threads belong to the revision they refer to, not the time someone read the work.
type Threads = Map<number, CommentThread[]>;
const Context = createContext<Threads | "loading" | "failed" | null>(null);
export const useThreads = () => useContext(Context);

export function SessionContext({ documentId, current, sessions, own, closed, later, checking, unavailable, onConflict, children }: {
  documentId: string; current: () => boolean; sessions: ReplaySession[];
  own: boolean; checking?: boolean; unavailable?: boolean; onConflict?: () => void; closed?: boolean; later: boolean; children: ReactNode;
}) {
  const [threads, setThreads] = useState<readonly CommentThread[] | "loading" | "failed">("loading");
  useEffect(() => {
    if (later || !sessions.length) return;
    let live = true;
    void listComments(documentId, current).then(result => {
      if (live && current()) setThreads(result.kind === "ok" ? result.threads : "failed");
    }, () => { if (live && current()) setThreads("failed"); });
    return () => { live = false; };
  }, [documentId, current, later, sessions]);
  const grouped = useMemo(() => {
    if (typeof threads === "string") return threads;
    const map: Threads = new Map();
    for (const thread of threads) {
      const index = thread.revision === null ? -1 : thread.revision - 1;
      // A thread with no session to stand under is kept under 0, which no session has.
      const number = sessions.find(s => s.firstIndex <= index && s.lastIndex >= index)?.number ?? 0;
      const row = map.get(number) ?? [];
      row.push(thread);
      map.set(number, row);
    }
    return map;
  }, [threads, sessions]);
  if (later || !sessions.length) return children;
  return <SessionNotes documentId={documentId} sessions={sessions} current={current} own={own && !closed} closed={closed} checking={checking} unavailable={unavailable} onConflict={onConflict}>
    <StepAccess.Provider value={{ documentId, own, closed, current }}><Context.Provider value={grouped}>{children}</Context.Provider></StepAccess.Provider>
  </SessionNotes>;
}

export function ThreadList({ session }: { session: number }) {
  const threads = useThreads();
  if (threads === "failed") return <p role="status">Komentari se nisu mogli učitati.</p>;
  if (threads === "loading") return <p role="status">Učitavam komentare…</p>;
  const rows = threads?.get(session) ?? [];
  if (!rows.length) return <p>Uz ovu sesiju nema zabilježenih komentara.</p>;
  return <ol>{rows.map(thread => <li key={thread.id}>{thread.comments.map(comment =>
    <p key={comment.id}><strong>{comment.role === "teacher" ? "Nastavnik" : "Student"}</strong>{" — "}{comment.body ?? "Komentar je izbrisan."}</p>
  )}</li>)}</ol>;
}
