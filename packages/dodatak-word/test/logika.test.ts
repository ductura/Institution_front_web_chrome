// PROC-DODATAK-WORD: the code, the snapshot text, the device storage, the two routes and the Office adapter.
// Invented text and identifiers only.
import { describe, expect, it } from "vitest";

import { normaliseCode } from "../src/kod";
import { documentOf, languageOf, nonceOf, OFFICE_JS, RESTORE_HISTORY, SAVE_HISTORY, startOffice } from "../src/office";
import { MAX_SENT, readKept, STORAGE_KEY, writeKept, type KeyValue } from "../src/pohrana";
import { pair, sendSnapshot, type Call } from "../src/posluzitelj";
import { codePoints, MAX_CODE_POINTS, snapshotText } from "../src/snimka";
import { fakeWord } from "./lazni-office";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
function callOf(answer: Answer | Error) {
  const seen: { id: string; input: unknown }[] = [];
  const call = (async (id: string, input: unknown) => {
    seen.push({ id, input });
    if (answer instanceof Error) throw answer;
    return answer;
  }) as unknown as Call;
  return { call, seen };
}

function memory(): KeyValue & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

describe("the pairing code", () => {
  it("reads it as the server does: upper case, without spaces and hyphens", () => {
    expect(normaliseCode("abcd-efgh")).toBe("ABCDEFGH");
    expect(normaliseCode(" 2345 6789 ")).toBe("23456789");
  });
  it("refuses what can never be a code, so it is not sent", () => {
    for (const bad of ["", "ABCDEFG", "ABCDEFGHJ", "ABCDEFGI", "ABCDEFG0", "ABCDEFG1", "ABCDEFGL", "ABCDEFGO", "ABČDEFGH", "A".repeat(65), 12345678, null, undefined]) {
      expect({ bad, code: normaliseCode(bad) }).toEqual({ bad, code: null });
    }
  });
});

describe("the snapshot text", () => {
  it("has one form of line end and counts code points, not UTF-16 units", () => {
    expect(snapshotText("Prvi\rDrugi\r\nTreći\včetvrti")).toEqual({ kind: "ok", text: "Prvi\nDrugi\nTreći\nčetvrti", characters: 24 });
    expect(codePoints("a😀b")).toBe(3);
  });
  it("sends a text of exactly the bound and never cuts a longer one", () => {
    expect(snapshotText("x".repeat(MAX_CODE_POINTS))).toMatchObject({ kind: "ok", characters: MAX_CODE_POINTS });
    expect(snapshotText("😀".repeat(MAX_CODE_POINTS + 1))).toEqual({ kind: "tooLong", characters: MAX_CODE_POINTS + 1 });
  });
  it("does not send a NUL or a lone surrogate (the server refuses both)", () => {
    expect(snapshotText("a\u0000b")).toEqual({ kind: "unsendable" });
    expect(snapshotText("a\ud800b")).toEqual({ kind: "unsendable" });
    expect(snapshotText("a\udc00")).toEqual({ kind: "unsendable" });
    expect(snapshotText("{ } \\ ~ „and”")).toMatchObject({ kind: "ok" });
  });
});

describe("the device storage", () => {
  const link = { token: "izmisljeni-token", linkId: "l1", assignmentId: "a1" };
  it("keeps a link per document address, never for an unsaved one, and forgets it", () => {
    const storage = memory();
    expect(writeKept(storage, "https://izmisljeno.example/A.docx", { link, sent: [] })).toBe(true);
    expect(writeKept(storage, "", { link, sent: [] })).toBe(false);
    expect(readKept(storage, "https://izmisljeno.example/A.docx").link).toEqual(link);
    expect(readKept(storage, "https://izmisljeno.example/B.docx").link).toBeNull();
    writeKept(storage, "https://izmisljeno.example/A.docx", { link: null, sent: [] });
    expect(storage.map.has(STORAGE_KEY)).toBe(false);
  });
  it("keeps no text and at most the newest entries; a malformed or blocked storage reads as nothing kept", () => {
    const storage = memory();
    const sent = Array.from({ length: MAX_SENT + 5 }, (_, i) => ({ recordId: `r${i}`, receivedAt: "2026-12-13T10:00:00.000Z", characters: i, trigger: "interval" as const }));
    writeKept(storage, "u", { link, sent });
    expect(readKept(storage, "u").sent).toHaveLength(MAX_SENT);
    expect(storage.map.get(STORAGE_KEY)).not.toMatch(/text/);
    storage.map.set(STORAGE_KEY, "{nije json");
    expect(readKept(storage, "u")).toEqual({ link: null, sent: [] });
    storage.map.set(STORAGE_KEY, JSON.stringify({ u: { link: { token: "" }, sent: [{ recordId: 1 }] } }));
    expect(readKept(storage, "u")).toEqual({ link: null, sent: [] });
    const blocked: KeyValue = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => undefined };
    expect(readKept(blocked, "u")).toEqual({ link: null, sent: [] });
    expect(writeKept(blocked, "u", { link, sent: [] })).toBe(false);
    expect(readKept(null, "u")).toEqual({ link: null, sent: [] });
  });
});

describe("the two routes of the add-in", () => {
  it("pairs as Word and keeps only a Word token", async () => {
    const { call, seen } = callOf({ ok: true, status: 200, body: { token: "t", linkId: "l", assignmentId: "a", source: "addin_word" } });
    expect(await pair(call, "ABCDEFGH")).toEqual({ kind: "paired", token: "t", linkId: "l", assignmentId: "a" });
    expect(seen).toEqual([{ id: "addin.pair.post", input: { params: undefined, query: undefined, body: { code: "ABCDEFGH", application: "word" } } }]);
    expect(await pair(callOf({ ok: true, status: 200, body: { token: "t", linkId: "l", assignmentId: "a", source: "addin_libreoffice" } }).call, "ABCDEFGH")).toEqual({ kind: "unavailable" });
  });
  it("reads 404 as a wrong code and anything else as unavailable, never as paired", async () => {
    expect(await pair(callOf({ ok: false, status: 404, code: "not_found" }).call, "ABCDEFGH")).toEqual({ kind: "wrongCode" });
    expect(await pair(callOf({ ok: false, status: 503, code: "unavailable" }).call, "ABCDEFGH")).toEqual({ kind: "unavailable" });
    expect(await pair(callOf({ ok: false, status: 0, code: "unexpected" }).call, "ABCDEFGH")).toEqual({ kind: "unavailable" });
    expect(await pair(callOf(new Error("offline")).call, "ABCDEFGH")).toEqual({ kind: "unavailable" });
  });
  it("sends a snapshot and reads each refusal as what it is", async () => {
    const { call, seen } = callOf({ ok: true, status: 201, body: { recordId: "r", source: "addin_word", receivedAt: "2026-12-13T10:00:00.000Z" } });
    expect(await sendSnapshot(call, "Tekst", "interval")).toEqual({ kind: "sent", recordId: "r", receivedAt: "2026-12-13T10:00:00.000Z" });
    expect(seen[0]).toEqual({ id: "addin.records.post", input: { params: undefined, query: undefined, body: { kind: "snapshot", trigger: "interval", text: "Tekst" } } });
    expect(await sendSnapshot(callOf({ ok: false, status: 401, code: "unauthorized" }).call, "T", "interval")).toEqual({ kind: "revoked" });
    expect(await sendSnapshot(callOf({ ok: false, status: 429, code: "too_many_attempts" }).call, "T", "interval")).toEqual({ kind: "tooSoon" });
    expect(await sendSnapshot(callOf({ ok: false, status: 413, code: "body_too_large" }).call, "T", "interval")).toEqual({ kind: "refused" });
    expect(await sendSnapshot(callOf({ ok: false, status: 422, code: "invalid_input" }).call, "T", "interval")).toEqual({ kind: "refused" });
    expect(await sendSnapshot(callOf({ ok: false, status: 503, code: "unavailable" }).call, "T", "interval")).toEqual({ kind: "unavailable" });
    expect(await sendSnapshot(callOf(new Error("offline")).call, "T", "interval")).toEqual({ kind: "unavailable" });
  });
});

describe("the Office adapter", () => {
  it("reads only the body of its document and listens to its paragraph changes", async () => {
    const fake = fakeWord({ text: "Izmišljeni uvod.", url: "https://izmisljeno.example/A.docx" });
    const doc = documentOf(fake.office, fake.word);
    expect(doc.url).toBe("https://izmisljeno.example/A.docx");
    expect(await doc.readBody()).toBe("Izmišljeni uvod.");
    expect(fake.reads).toBe(1);
    let changes = 0;
    const stop = await doc.watchChanges(() => { changes++; });
    fake.change();
    expect(changes).toBe(1);
    await stop?.();
    fake.change();
    expect(changes).toBe(1);
    expect(fake.handlers.size).toBe(0);
  });
  it("has no change events without WordApi 1.6, and an unsaved document has no address", async () => {
    const fake = fakeWord({ events: false, url: "" });
    const doc = documentOf(fake.office, fake.word);
    expect(await doc.watchChanges(() => undefined)).toBeNull();
    expect(doc.url).toBe("");
  });
  it("speaks Croatian only to a Croatian Word", () => {
    expect(languageOf("hr-HR")).toBe("hr");
    expect(languageOf("en-US")).toBe("en");
    expect(languageOf(undefined)).toBe("en");
  });
  it("is not Word without Office.js, in another host, or when Office never gets ready", async () => {
    expect(await startOffice(10)).toEqual({ kind: "notWord" });
    const excel = fakeWord({ host: "Excel" });
    globalThis.Office = excel.office;
    globalThis.Word = excel.word;
    expect(await startOffice(10)).toEqual({ kind: "notWord" });
    globalThis.Office = { ...excel.office, onReady: () => new Promise(() => undefined) };
    expect(await startOffice(10)).toEqual({ kind: "notWord" });
    const word = fakeWord();
    globalThis.Office = word.office;
    globalThis.Word = word.word;
    expect(await startOffice(10)).toMatchObject({ kind: "ready" });
    globalThis.Office = undefined;
    globalThis.Word = undefined;
  });

  it("looks for Word only once Office is ready, since Office.js loads Word's library on its own", async () => {
    const word = fakeWord();
    globalThis.Word = undefined;
    globalThis.Office = { ...word.office, onReady: async () => { globalThis.Word = word.word; return { host: "Word" }; } };
    expect(await startOffice(10)).toMatchObject({ kind: "ready" });
    globalThis.Office = { ...word.office, onReady: async () => ({ host: "Word" }) };
    globalThis.Word = undefined;
    expect(await startOffice(10)).toEqual({ kind: "notWord" });
    globalThis.Office = undefined;
  });
});

describe("loading Office.js", () => {
  it("comes from Microsoft's hosted address over https, with the page's nonce", () => {
    expect(OFFICE_JS).toBe("https://appsforoffice.microsoft.com/lib/1/hosted/office.js");
    expect(nonceOf("default-src 'self'; script-src 'self' 'nonce-AAAAAAAAAAAAAAAAAAAAAA==' 'strict-dynamic'")).toBe("AAAAAAAAAAAAAAAAAAAAAA==");
    expect(nonceOf(null)).toBeUndefined();
    expect(nonceOf("script-src 'nonce-kratko'")).toBeUndefined();
  });

  it("keeps the History API that Office.js nulls and gives it back after it", () => {
    const pushState = () => undefined;
    const replaceState = () => undefined;
    const win = { history: { pushState, replaceState } as { pushState: unknown; replaceState: unknown } };
    const run = (code: string) => new Function("window", code)(win);
    run(SAVE_HISTORY);
    win.history.pushState = null;
    win.history.replaceState = null;
    run(RESTORE_HISTORY);
    expect(win.history).toEqual({ pushState, replaceState });
  });
});
