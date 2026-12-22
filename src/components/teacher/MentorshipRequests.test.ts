// WEB-32 (N-16, B-6), LOK-WEB-5: the card of mentorship requests over invented
// requests in the server's shape; no real call.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { ApiResult, Input } from "@/client/api";
import type { MentorshipCall, MentorshipRequest } from "@/client/mentorship-requests";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms.ts";
import MentorshipRequests, { decisionNote, MentorshipRequestsView, reasonToSend, submitDecision } from "./MentorshipRequests";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const t = messagesHr.mentorshipRequests;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const request = (n: number, studentName: string | null): MentorshipRequest => ({
  requestId: `2d8b3e4a-6c7f-4a01-9c3d-4e5f6a7b8c${String(n).padStart(2, "0")}`,
  studentName, workType: "bachelor_thesis", requestedAt: "2026-11-10T08:00:00Z",
});
const HERE = "/nastavnik/radovi-uz-mentora";

describe("decisionNote (B-6)", () => {
  it("says approved or declined only after the server recorded it, and drops the request", () => {
    expect(decisionNote({ kind: "odluceno", requestId: "x", decision: "approve" }, "approve")).toEqual({ tone: "status", text: t.approved, drop: true });
    expect(decisionNote({ kind: "odluceno", requestId: "x", decision: "decline" }, "decline")).toEqual({ tone: "status", text: t.declined, drop: true });
  });

  it("drops an already decided request with a notice, not a success", () => {
    expect(decisionNote({ kind: "vec-odluceno" }, "approve")).toEqual({ tone: "alert", text: t.alreadyDecided, drop: true });
  });

  it("keeps the request on an unknown outcome or an error, and never says it was decided", () => {
    for (const outcome of [{ kind: "nepoznato" }, { kind: "greska", code: "invalid" }] as const) {
      const note = decisionNote(outcome, "approve");
      expect(note?.drop).toBe(false);
      expect(note?.tone).toBe("alert");
      expect([t.approved, t.declined]).not.toContain(note?.text);
    }
  });

  it("leaves an ended session to the sign-in", () => {
    expect(decisionNote({ kind: "session-expired" }, "decline")).toBeNull();
  });
});

describe("reasonToSend", () => {
  it("sends no reason for a blank field and a trimmed one otherwise", () => {
    expect(reasonToSend("")).toBeUndefined();
    expect(reasonToSend("  \n ")).toBeUndefined();
    expect(reasonToSend("  Tema je izvan mog područja. ")).toBe("Tema je izvan mog područja.");
  });
});

// A synthetic transport: records each call and gives the answer it was set up with.
type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
/** An invented answer, also one the contract forbids, in the place of the route's own. */
const typed = <Id extends Parameters<MentorshipCall>[0]>(answer: Answer) => answer as ApiResult<Id>;
function transport(answer: Answer | Error) {
  const calls: Parameters<MentorshipCall>[] = [];
  const call: MentorshipCall = async <Id extends Parameters<MentorshipCall>[0]>(...args: [Id, Input<Id>]) => {
    calls.push(args);
    if (answer instanceof Error) throw answer;
    return typed<Id>(answer);
  };
  return { call, calls };
}
function deps(call: MentorshipCall | null) {
  const seen = { refresh: 0, signIn: 0 };
  return { seen, deps: { call, refresh: () => { seen.refresh += 1; }, signIn: () => { seen.signIn += 1; } } };
}
const ONE = request(1, "Iva Ogledna");

describe("submitDecision over a synthetic transport (B-6, ARH-E2)", () => {
  const inPath = { params: { requestId: ONE.requestId }, query: undefined };
  const declined = { requestId: ONE.requestId, state: "declined" };
  const approved = { requestId: ONE.requestId, state: "approved", mentorshipId: "4f0d5a6c-8e91-4c23-9e5f-6a7b8c9d0e1f" };

  it("\"Odbij\" → \"Odbij zahtjev\" sends the trimmed reason to the decline route, then drops the request and reads the page again", async () => {
    const { call, calls } = transport({ ok: true, status: 200, body: declined });
    const { seen, deps: d } = deps(call);
    expect(await submitDecision(d, ONE, "decline", "  Tema je izvan mog područja.  ")).toEqual({ tone: "status", text: t.declinedWithReason, drop: true });
    expect(calls).toEqual([["mentorship.request-decline.post", { ...inPath, body: { reason: "Tema je izvan mog područja." } }]]);
    expect(seen).toEqual({ refresh: 1, signIn: 0 });
  });

  it("a blank reason is not sent; approve goes to the approve route and never sends one", async () => {
    const dec = transport({ ok: true, status: 200, body: declined });
    expect(await submitDecision(deps(dec.call).deps, ONE, "decline", "   ")).toEqual({ tone: "status", text: t.declined, drop: true });
    expect(dec.calls[0]).toEqual(["mentorship.request-decline.post", { ...inPath, body: {} }]);
    const app = transport({ ok: true, status: 200, body: approved });
    const { seen, deps: d } = deps(app.call);
    expect(await submitDecision(d, ONE, "approve", "ostatak iz polja")).toEqual({ tone: "status", text: t.approved, drop: true });
    expect(app.calls).toEqual([["mentorship.request-approve.post", inPath]]);
    expect(seen.refresh).toBe(1);
  });

  it("a retry after a broken connection sends the same request id and shows the catalog message each time", async () => {
    const calls: Parameters<MentorshipCall>[] = [];
    let attempt = 0;
    const call: MentorshipCall = async <Id extends Parameters<MentorshipCall>[0]>(...args: [Id, Input<Id>]) => {
      calls.push(args);
      attempt += 1;
      if (attempt === 1) throw new TypeError("Failed to fetch");
      return typed<Id>({ ok: true, status: 200, body: approved });
    };
    const { seen, deps: d } = deps(call);
    expect(await submitDecision(d, ONE, "approve")).toEqual({ tone: "alert", text: t.unknown, drop: false });
    expect(await submitDecision(d, ONE, "approve")).toEqual({ tone: "status", text: t.approved, drop: true });
    expect(calls).toEqual([["mentorship.request-approve.post", inPath], ["mentorship.request-approve.post", inPath]]);
    expect(calls.map(([id]) => id)).not.toContain(["teacher", "mentorship-request-decision", "post"].join("."));
    expect(seen).toEqual({ refresh: 1, signIn: 0 });
  });

  it("422 shows the catalog message for an invalid reason and keeps the request", async () => {
    const { seen, deps: d } = deps(transport({ ok: false, status: 422, code: "invalid_input" }).call);
    expect(await submitDecision(d, ONE, "decline", "Razlog")).toEqual({ tone: "alert", text: t.invalid, drop: false });
    expect(seen).toEqual({ refresh: 0, signIn: 0 });
  });

  it.each([
    ["503", { ok: false, status: 503, code: "unavailable" } as const],
    ["404", { ok: false, status: 404, code: "not_found" } as const],
    ["an answer for another decision", { ok: true, status: 200, body: approved } as const],
    ["the old answer shape", { ok: true, status: 200, body: { decision: "decline" } } as const],
    ["a broken connection", new TypeError("Failed to fetch")],
  ])("%s keeps the request, says nothing of success and reads nothing again", async (_name, answer) => {
    const { call } = transport(answer);
    const { seen, deps: d } = deps(call);
    expect(await submitDecision(d, ONE, "decline", "Razlog")).toEqual({ tone: "alert", text: t.unknown, drop: false });
    expect(seen).toEqual({ refresh: 0, signIn: 0 });
  });

  it("409 drops the request as already decided and reads the page again", async () => {
    const { seen, deps: d } = deps(transport({ ok: false, status: 409, code: "conflict" }).call);
    expect(await submitDecision(d, ONE, "approve")).toEqual({ tone: "alert", text: t.alreadyDecided, drop: true });
    expect(seen).toEqual({ refresh: 1, signIn: 0 });
  });

  it("401 goes to the sign-in with no note", async () => {
    const { seen, deps: d } = deps(transport({ ok: false, status: 401, code: "session_expired" }).call);
    expect(await submitDecision(d, ONE, "approve")).toBeNull();
    expect(seen).toEqual({ refresh: 0, signIn: 1 });
  });

  it("without a transport (TODO(ugovor)) nothing is sent and the outcome is unknown", async () => {
    const { seen, deps: d } = deps(null);
    expect(await submitDecision(d, ONE, "approve")).toEqual({ tone: "alert", text: t.unknown, drop: false });
    expect(seen).toEqual({ refresh: 0, signIn: 0 });
  });
});

describe("MentorshipRequests", () => {
  it("draws each request with its student, type and both decisions; no title (the server sends none)", () => {
    const html = renderToStaticMarkup(h(MentorshipRequestsView, {
      read: { kind: "ready", requests: [request(1, "Iva Ogledna"), request(2, null)] }, here: HERE, call: null,
    }));
    const shown = text(html);
    expect(shown).toContain(t.title);
    expect(shown).toContain("Iva Ogledna Završni rad Zahtjev poslan");
    expect(shown).toContain(`${t.unnamed} Završni rad Zahtjev poslan`);
    expect(html).toContain(`aria-label="${t.approve}: Iva Ogledna"`);
    expect(html).toContain(`aria-label="${t.decline}: ${t.unnamed}"`);
    expect(shown).not.toContain(t.approved);
  });

  it("tells the student sees the reason only when one was typed (N-16)", () => {
    const ok = { kind: "odluceno", requestId: "x", decision: "decline" } as const;
    expect(decisionNote(ok, "decline", true)?.text).toBe("Zahtjev je odbijen. Student vidi odgovor i razlog.");
    expect(decisionNote(ok, "decline", false)?.text).toBe("Zahtjev je odbijen. Student vidi odgovor.");
    expect(t.empty).toBe("Nema zahtjeva na čekanju.");
  });

  it("says when there is no request", () => {
    const shown = text(renderToStaticMarkup(h(MentorshipRequestsView, { read: { kind: "ready", requests: [] }, here: HERE, call: null })));
    expect(shown).toContain(t.empty);
  });

  it("says an unread list is unavailable, never empty, with a way to try again", () => {
    const html = renderToStaticMarkup(h(MentorshipRequests, { read: { kind: "unavailable" }, here: HERE }));
    expect(text(html)).toContain(t.unavailable);
    expect(text(html)).not.toContain(t.empty);
    expect(html).toContain(`href="${HERE}"`);
    // Design alignment 27. 11. 2026.: the alert box, with the link to try again under it.
    expect(html).toMatch(/<p role="alert"[^>]*>[^<]*<\/p><p[^>]*><a[^>]*href=/);
    expect(html).not.toContain("\u00b7");
  });

  it("uses no forbidden term", () => {
    expect(findForbiddenTerms(Object.values(t).join("\n"))).toEqual([]);
  });
});
