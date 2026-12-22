import { afterEach, describe, expect, it } from "vitest";

import { readJournalScope } from "@/components/editor/EditorPage.scope";

import { readSession } from "./api";
import { notePagePerson, pagePerson } from "./page-person";

// ED-OFFLINE-OTVORI: the person of this page is the gate of a work opened offline, so both session
// reads must set it from the answer and forget it on a sign-out or an answer without a scope.
// Invented scopes and session tags only.
const ANA = "a".repeat(64);
const TAG = "izmisljena-sesija-ana-01";
const BASE = "https://ductura.example";

const ME = { displayName: null, institution: { slug: "test", displayName: null }, roles: ["student"], journalScope: ANA, sessionTag: "b".repeat(64) };

const answer = (status: number, body?: object): typeof fetch => async () =>
  body === undefined ? new Response(null, { status }) : new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const unreachable: typeof fetch = async () => { throw new TypeError("Failed to fetch"); };

afterEach(() => notePagePerson(null));

describe("page person", () => {
  it("is unknown until noted, keeps only an opaque scope and forgets on anything else", () => {
    expect(pagePerson()).toBeNull();
    notePagePerson(ANA);
    expect(pagePerson()).toBe(ANA);
    for (const other of [null, undefined, "", "A".repeat(64), "a".repeat(63), 42, { scope: ANA }]) {
      notePagePerson(ANA);
      notePagePerson(other);
      expect(pagePerson()).toBeNull();
    }
  });
});

describe("readSession notes the person of the page", () => {
  it("a signed-in answer with a scope sets it", async () => {
    await readSession({ baseUrl: BASE, fetchImpl: answer(200, ME) });
    expect(pagePerson()).toBe(ANA);
  });

  it("a sign-out, a missing role and an answer without a scope forget it", async () => {
    for (const fetchImpl of [answer(401), answer(403), answer(200, { name: "Ogledna Osoba" }), answer(200, { ...ME, journalScope: "nije-scope" }), answer(200, { ...ME, extra: 1 })]) {
      notePagePerson(ANA);
      await readSession({ baseUrl: BASE, fetchImpl });
      expect(pagePerson()).toBeNull();
    }
  });

  it("no answer at all, a 503 or an unreadable 200 keeps the person this page already confirmed", async () => {
    const html: typeof fetch = async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } });
    const cut: typeof fetch = async () => new Response("{", { status: 200, headers: { "content-type": "application/json" } });
    notePagePerson(ANA);
    for (const fetchImpl of [unreachable, answer(503, { error: "unavailable" }), html, cut]) {
      await readSession({ baseUrl: BASE, fetchImpl });
      expect(pagePerson()).toBe(ANA);
    }
  });
});

describe("readJournalScope notes the person of the page", () => {
  it("a signed-in answer with a scope sets it", async () => {
    await readJournalScope({ baseUrl: BASE, transport: answer(200, { journalScope: ANA, sessionTag: TAG }), now: () => 1_000 });
    expect(pagePerson()).toBe(ANA);
  });

  it("a sign-out and an answer without a scope forget it", async () => {
    for (const transport of [answer(401), answer(200, { sessionTag: TAG }), answer(200, { journalScope: "nije-scope", sessionTag: TAG })]) {
      notePagePerson(ANA);
      await readJournalScope({ baseUrl: BASE, transport, now: () => 1_000 });
      expect(pagePerson()).toBeNull();
    }
  });

  it("no answer at all keeps the person this page already confirmed", async () => {
    notePagePerson(ANA);
    expect(await readJournalScope({ baseUrl: BASE, transport: unreachable })).toEqual({ kind: "unavailable", offline: true });
    expect(pagePerson()).toBe(ANA);
  });
});
