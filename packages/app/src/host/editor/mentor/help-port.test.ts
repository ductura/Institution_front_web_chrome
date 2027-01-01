import { describe, expect, it, vi } from "vitest";
import { createApi } from "@/client/api";
import { MAX_REMEMBERED, sendWithKey } from "../../shared/actions/request-key";
import { readMentorHelp } from "./help-port";

const assignment = "00000000-0000-4000-8000-000000000001";
const student = "00000000-0000-4000-8000-000000000002";
const mentor = "00000000-0000-4000-8000-000000000003";
const work = "izmisljeni-rad-38";
const question = "Zapelo mi je u radu. Mogu li dobiti pomoć?";
const date = "2026-10-01T08:00:00.000Z";
const row = {
  mentorshipId: "00000000-0000-4000-8000-000000000004", assignmentId: assignment, workType: "master_thesis",
  topic: "Tema ostaje izvan poruke", mentorId: mentor, mentorName: { givenName: "Iva", familyName: "Ogledna" },
  startedAt: date, openedBy: "teacher",
};
const context = { kind: "work", workId: work };
const conversationId = "00000000-0000-4000-8000-000000000005";
const message = { conversationId, messageId: "00000000-0000-4000-8000-000000000006", senderId: student, body: question, createdAt: date };
const conversation = {
  conversationId, createdBy: student, kind: "direct", memberIds: [mentor, student], title: null,
  createdAt: date, lastMessage: message, unreadCount: 0, context,
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const list = (...mentorships: unknown[]) => json({ mentorships });
const sent = () => json({ conversation, message }, 201);
const refused = (status: number) => json({ error: status === 401 ? "unauthorized" : "not_found" }, status);

function mock(...answers: (Response | Error)[]) {
  const calls: { path: string; body: unknown }[] = [];
  const call = createApi({ baseUrl: "https://example.test", fetchImpl: async (url, init) => {
    calls.push({ path: new URL(String(url)).pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const answer = answers.shift();
    if (!answer || answer instanceof Error) throw answer;
    return answer;
  } });
  return { calls, read: () => readMentorHelp(call, assignment, work, question) };
}
const read = { path: "/api/v1/student/mentorships", body: undefined };
const write = { path: "/api/v1/conversations", body: { participantIds: [mentor], body: question, context, requestKey: expect.any(String) } };

describe("R-38 direct help", () => {
  it("binds the preview to the recipient, rechecks, and sends only the question once", async () => {
    const { calls, read: load } = mock(list({ ...row, assignmentId: null }, row), list(row), sent());
    const help = await load();
    expect(help).toMatchObject({ kind: "ready", name: "Iva Ogledna", message: question });
    if (help.kind !== "ready") throw new Error("no preview");
    expect(calls).toEqual([read]);
    expect(await Promise.all([help.send(), help.send()])).toEqual(["sent", "sent"]);
    expect(await help.send()).toBe("sent");
    expect(calls).toEqual([read, read, write]);
  });

  it.each([
    [list(), "none"], [list({ ...row, assignmentId: student }), "none"], [list(row, row), "unavailable"],
    [list({ ...row, mentorName: null }), "unavailable"], [list({ ...row, mentorName: { givenName: " ", familyName: "X" } }), "unavailable"],
    [list({}), "unavailable"], [refused(401), "signedOut"], [new Error(), "unavailable"],
  ] as const)("withholds an unsafe preview %#", async (answer, kind) => {
    const api = mock(answer);
    expect(await api.read()).toEqual({ kind });
    expect(api.calls).toEqual([read]);
  });

  it.each([
    [list(), "changed"], [list({ ...row, mentorId: student }), "changed"], [list({ ...row, mentorshipId: student }), "changed"],
    [list({ ...row, mentorName: { ...row.mentorName, givenName: "Ivo" } }), "changed"],
    [list(row, row), "failed"], [refused(401), "signedOut"], [new Error(), "failed"],
  ] as const)("does not send on changed or unreadable mentorship %#", async (answer, outcome) => {
    const api = mock(list(row), answer);
    const help = await api.read();
    if (help.kind !== "ready") throw new Error("no preview");
    expect(await help.send()).toBe(outcome);
    expect(api.calls).toEqual([read, read]);
  });

  it("never tries the shared thread or a context-free request after refusal", async () => {
    const api = mock(list(row), list(row), refused(404));
    const help = await api.read();
    if (help.kind !== "ready") throw new Error("no preview");
    expect(await help.send()).toBe("failed");
    expect(api.calls).toEqual([read, read, write]);
  });

  it("rechecks and repeats the identical key after lost or inconsistent confirmations", async () => {
    const wrong = json({ conversation: { ...conversation, context: null }, message }, 201);
    const api = mock(list(row), list(row), new Error(), list(row), wrong, list(row), sent());
    const help = await api.read();
    if (help.kind !== "ready") throw new Error("no preview");
    expect(await help.send()).toBe("unknown");
    expect(await help.send()).toBe("unknown");
    expect(await help.send()).toBe("sent");
    expect(api.calls).toEqual([read, read, write, read, api.calls[2], read, api.calls[2]]);
  });

  it("retains the original key even if many other writes displace it in the tab", async () => {
    const api = mock(list(row), list(row), new Error(), list(row), sent());
    const help = await api.read();
    if (help.kind !== "ready") throw new Error("no preview");
    expect(await help.send()).toBe("unknown");
    for (let i = 0; i < MAX_REMEMBERED; i++) {
      await sendWithKey("mock.other", { i }, async () => ({ ok: false, status: 503, code: "unavailable" }));
    }
    expect(await help.send()).toBe("sent");
    expect(api.calls).toEqual([read, read, write, read, api.calls[2]]);
  });

  it("closes a lost request when the mentor changes and allows a separate read", async () => {
    const next = { ...row, mentorId: student };
    const api = mock(list(row), list(row), new Error(), list(next), list(next));
    const help = await api.read();
    if (help.kind !== "ready") throw new Error("no preview");
    expect(await help.send()).toBe("unknown");
    expect(await help.send()).toBe("changed");
    expect(await api.read()).toMatchObject({ kind: "ready", recipientId: student });
    expect(api.calls).toEqual([read, read, write, read, read]);
  });

  it("closes an expired request without writing again", async () => {
    const api = mock(list(row), list(row), new Error(), list(row));
    const help = await api.read();
    if (help.kind !== "ready") throw new Error("no preview");
    expect(await help.send()).toBe("unknown");
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 86_400_000);
    try {
      expect(await help.send()).toBe("expired");
      expect(api.calls).toEqual([read, read, write, read]);
    } finally {
      clock.mockRestore();
    }
  });
});
