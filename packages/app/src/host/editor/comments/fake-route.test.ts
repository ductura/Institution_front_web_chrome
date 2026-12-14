// In-memory stand-in for collaboration.comments.post (/api/v1/comments/<action>) for the tests of
// the real port (PIL-K-KOMENTARI-EDITOR). Invented texts and ids only.
export const ORIGIN = "https://ductura.example.invalid";
const T1 = "aaaaaaaa-0000-4000-8000-000000000001";
const T2 = "aaaaaaaa-0000-4000-8000-000000000002";
export const ANCHOR = {
  nodeId: "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6", quote: "kućno kompostiranje", prefix: "Tema je ", suffix: " u gradu",
  startHint: 8, endHint: 27,
};

type Row = { kind?: string | null; revision?: number | null; threadId: string; commentId: string; position: number; authorRole: "teacher" | "student"; isOwn: boolean; body: string | null; anchor: unknown; state: string; createdWindow: string; deletedWindow: string | null; confirmed?: boolean; also?: unknown[]; suggestion?: unknown };

/** The route of the server, in memory: the student may reply; `status` forces an answer. */
export function fakeRoute(opts: {
  status?: number; teacherOnly?: boolean; prompt?: string;
  /** Rows without a kind, as the route answers for records older than D43. */
  noKinds?: boolean;
  /** The first thread ("must") starts resolved, so it waits for the mentor's confirmation. */
  resolvedMust?: boolean;
  /** The work's versions (work.versions.get); without it that route answers 404. */
  versions?: { kind: "submission" | "checkpoint"; revision: number }[];
  /** The open round (work.revision-due.get); `null` is "nothing sent back"; without it 404. */
  due?: { round: number; revisionDueAt: string | null; returnedAt: string } | null;
  /** ED-D-PRIJEDLOG: the teacher's proposed text carried on the first thread ("must"). */
  suggestion?: { suggestionId: string; text: string; state: string };
} = {}, suggestions?: (url: string, body: Record<string, unknown>) => Response) {
  let n = 0;
  const id = () => `bbbbbbbb-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const rows: Row[] = [
    { kind: "must", revision: 1, threadId: T1, commentId: id(), position: 1, authorRole: "teacher", isOwn: false, body: opts.prompt ?? "Tvrdnja traži izvor.", anchor: ANCHOR, state: "open", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null },
    { kind: null, revision: 1, threadId: T1, commentId: id(), position: 2, authorRole: "student", isOwn: true, body: "Dodat ću izvor.", anchor: null, state: "open", createdWindow: "2026-11-20T11:00:00.000Z", deletedWindow: null },
    { kind: null, revision: 3, threadId: T2, commentId: id(), position: 1, authorRole: "teacher", isOwn: false, body: "Jasan uvod.", anchor: null, state: "resolved", createdWindow: "2026-11-20T10:10:00.000Z", deletedWindow: null },
  ];
  if (opts.suggestion) rows[0]!.suggestion = opts.suggestion;
  if (opts.resolvedMust) for (const r of rows) if (r.threadId === T1) r.state = "resolved";
  const calls: { action: string; body: Record<string, unknown> }[] = [];
  const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), {
    status, headers: body === undefined ? {} : { "content-type": "application/json" },
  });
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const action = String(url).split("/").at(-1)!;
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    // EDI-R10: the proposals route is another route; it has its own stand-in (suggestions-route.test.ts).
    if (String(url).includes("/suggestions/")) return suggestions?.(String(url), body) ?? json(404);
    // The reads next to the comments (D53): the versions of the work and its open round.
    if (action === "versions") {
      return opts.versions
        ? json(200, { versions: opts.versions.map((v) => ({ ...v, savedMinute: "2026-11-19T10:00:00.000Z", ...(v.kind === "submission" ? { afterDeadline: false } : {}) })), nextBeforeRevision: null })
        : json(404);
    }
    if (action === "revision-due") return opts.due === undefined ? json(404) : json(200, { returned: opts.due });
    calls.push({ action, body });
    if (action === "list") {
      // The derived fields of the server: the round counts the submissions before the thread's revision.
      const submissions = (opts.versions ?? []).filter((v) => v.kind === "submission").map((v) => v.revision);
      const listed = rows.map(({ also, confirmed, ...r }) => ({
        ...r,
        kind: opts.noKinds ? null : r.kind,
        round: opts.versions && r.revision != null ? 1 + submissions.filter((s) => s < r.revision!).length : null,
        mandatory: !opts.noKinds && r.kind === "must",
        confirmed: confirmed === true,
        also: r.position === 1 ? (also ?? []) : [],
      }));
      return json(200, { comments: listed });
    }
    if (opts.status) return json(opts.status);
    if (action === "reply") {
      const thread = rows.filter((r) => r.threadId === body.threadId);
      if (thread.length === 0) return json(403);
      rows.splice(rows.indexOf(thread.at(-1)!) + 1, 0, { ...thread[0]!, commentId: id(), position: thread.length + 1, authorRole: "student", isOwn: true, body: String(body.body), anchor: null, createdWindow: "2026-11-23T09:00:00.000Z" });
      return json(200, { id: rows.at(-1)!.commentId });
    }
    if (opts.teacherOnly) return json(403);
    if (action === "create") {
      // D49: a comment with anchor null is a thread on the whole work.
      const thread = `aaaaaaaa-0000-4000-8000-${String(rows.length + 100).padStart(12, "0")}`;
      rows.push({ kind: null, revision: null, threadId: thread, commentId: id(), position: 1, authorRole: "teacher", isOwn: true, body: String(body.body), anchor: body.anchor ?? null, state: "open", createdWindow: "2026-11-23T10:00:00.000Z", deletedWindow: null });
      return json(200, { id: rows.at(-1)!.commentId });
    }
    if (action === "resolve" || action === "reopen") {
      for (const r of rows) {
        if (r.threadId !== body.threadId) continue;
        r.state = action === "resolve" ? "resolved" : "open";
        r.confirmed = false; // any change of the state clears the confirmation
      }
      return json(204);
    }
    // SRV-ED-KOM-POTVRDA: 409 unless the thread is resolved, "must" and not yet confirmed.
    if (action === "confirm" || action === "send-back") {
      const head = rows.find((r) => r.threadId === body.threadId && r.position === 1);
      if (!head) return json(404);
      if (head.state !== "resolved" || head.kind !== "must" || head.confirmed) return json(409);
      for (const r of rows) if (r.threadId === head.threadId) { r.confirmed = action === "confirm"; if (action === "send-back") { r.state = "open"; r.confirmed = false; } }
      return json(204);
    }
    // SRV-ED-KOM-VISE-MJESTA: 409 for a resolved or general thread or a place the thread already has.
    if (action === "comment-places") {
      const head = rows.find((r) => r.threadId === body.threadId && r.position === 1);
      if (!head) return json(404);
      const anchor = body.anchor as { nodeId: string; startHint: number };
      const same = (a: unknown) => (a as { nodeId?: string; startHint?: number } | null)?.nodeId === anchor.nodeId && (a as { startHint?: number }).startHint === anchor.startHint;
      if (head.state === "resolved" || head.anchor === null || same(head.anchor) || (head.also ?? []).some(same)) return json(409);
      head.also = [...(head.also ?? []), body.anchor];
      return json(204);
    }
    return json(404);
  }) as typeof fetch;
  return { fetchImpl, calls, options: { baseUrl: ORIGIN, fetchImpl } };
}

// A test file, so the scans for direct calls leave this stand-in alone; it checks itself once.
import { expect, it } from "vitest";
it("the stand-in route lists its invented threads", async () => {
  const route = fakeRoute();
  const answer = await route.fetchImpl(`${ORIGIN}/x/list`, { method: "POST", body: "{}" });
  expect(((await answer.json()) as { comments: unknown[] }).comments).toHaveLength(3);
});
