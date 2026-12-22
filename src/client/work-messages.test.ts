// ARH-S9b: a message beside a work, sent again after a lost answer, repeats its requestKey. Invented ids and texts only.
import { expect, it } from "vitest";

import { createApi } from "./api";
import { sendWorkMessage, settleShownMessages } from "./work-messages";

const DOC = "00000000-0000-4000-8000-0000000000d1";
const OTHER_DOC = "00000000-0000-4000-8000-0000000000d2";

/** Sends once to a server that answers with `status`, and returns the body that went out. */
async function sent(documentId: string, text: string, status: number): Promise<{ text: string; requestKey: string }> {
  const bodies: string[] = [];
  const fetchImpl = (async (_: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(String(init?.body));
    return new Response(JSON.stringify({ error: "x", code: "x" }), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  await Promise.resolve(sendWorkMessage(documentId, text, createApi({ baseUrl: "https://app.test", fetchImpl }))).catch(() => undefined);
  expect(bodies).toHaveLength(1);
  return JSON.parse(bodies[0]!) as { text: string; requestKey: string };
}

it("keeps the key while the outcome is unknown, for this work and this text only", async () => {
  const first = await sent(DOC, "Ogledna poruka.", 503);
  expect(first).toEqual({ text: "Ogledna poruka.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown });
  expect((await sent(OTHER_DOC, "Ogledna poruka.", 503)).requestKey).not.toBe(first.requestKey);
  expect(await sent(DOC, "Ogledna poruka.", 503)).toEqual(first);
  expect((await sent(DOC, "Druga poruka.", 503)).requestKey).not.toBe(first.requestKey);
});

it("a 422 is final: the same text goes out with a new key", async () => {
  const first = await sent(DOC, "Treća poruka.", 503);
  expect(await sent(DOC, "Treća poruka.", 422)).toEqual(first);
  expect((await sent(DOC, "Treća poruka.", 503)).requestKey).not.toBe(first.requestKey);
});

it("a lost message that the list shows is settled; one that was there before, or from the other side, is not", async () => {
  const message = (id: string, senderRole: "student" | "teacher") => ({ id, senderRole, text: "Da", createdAt: "2026-10-01T10:00:00Z" });
  const lost = createApi({ baseUrl: "https://app.test", fetchImpl: (async () => { throw new TypeError("lost"); }) as typeof fetch });
  await Promise.resolve(sendWorkMessage(DOC, "Da", lost, [message("old", "student")])).catch(() => undefined);
  expect(settleShownMessages(DOC, [message("old", "student"), message("theirs", "teacher")], "student")).toEqual([]);
  expect(settleShownMessages(OTHER_DOC, [message("new", "student")], "student")).toEqual([]);
  expect(settleShownMessages(DOC, [message("old", "student"), message("new", "student")], "student")).toEqual(["Da"]);
  expect(settleShownMessages(DOC, [message("new", "student")], "student")).toEqual([]);
});
