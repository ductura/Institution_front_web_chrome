// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { observeSession } from "@/client/session-marks";
import { answerWithKey, MAX_REMEMBERED, MAX_REMEMBERED_CHARS, releaseShown, sendWithKey, useRequestKey } from "./request-key";
import type { AnyAnswer } from "./write-outcome";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let send: ReturnType<typeof useRequestKey>;
let operation = "";
let count = 0;
const Form = ({ content }: { content: unknown }) => { send = useRequestKey(operation, content); return null; };

beforeEach(() => { operation = `test.write.${count++}`; localStorage.clear(); });
afterEach(close);
function close() { act(() => root?.unmount()); root = undefined; }
function open(content: unknown) {
  root ??= createRoot(document.createElement("div"));
  act(() => { root?.render(createElement(Form, { content })); });
}
/** Sends once and returns the key it went with. */
async function attempt(answer: AnyAnswer | "lost"): Promise<string> {
  let used = "";
  await send(async (key) => { used = key; if (answer === "lost") throw new TypeError("network"); return answer; });
  return used;
}
const no = (status: number): AnyAnswer => ({ ok: false, status, code: "x" });
const yes: AnyAnswer = { ok: true };

it("keeps the key after an interruption, through closing and reopening, until the write is confirmed", async () => {
  open({ a: 1 });
  const first = await attempt("lost");
  close();
  open({ a: 1 });
  expect(await attempt(no(503))).toBe(first);
  expect(await attempt(yes)).toBe(first);
  expect(await attempt(yes)).not.toBe(first);
});

it("changed content gets its own key, and the first content keeps its own, typed and undone or sent in between", async () => {
  open({ a: 1, b: undefined });
  const first = await attempt("lost");
  open({ a: 2 });
  open({ a: 1 });
  expect(await attempt("lost")).toBe(first);
  open({ a: 2 });
  const second = await attempt("lost");
  expect(second).not.toBe(first);
  open({ a: 1 });
  expect(await attempt("lost")).toBe(first);
});

const A = { text: "A" };
const B = { text: "B" };
/** Sends the content once and returns the key it went with. */
async function sent(content: unknown, answer: AnyAnswer | "lost", to = operation): Promise<string> {
  let used = "";
  await sendWithKey(to, content, async (key) => { used = key; if (answer === "lost") throw new TypeError("network"); return answer; });
  return used;
}

it.each([["unknown", "lost"], ["confirmed", yes], ["refused", no(422)]] as const)("A, B, A: with B %s, the unknown A goes again with its own key", async (_, answer) => {
  const a = await sent(A, "lost");
  const b = await sent(B, answer);
  expect(b).not.toBe(a);
  expect(await sent(A, yes)).toBe(a);
  expect(await sent(A, yes)).not.toBe(a);
});

it("A, B, B, A: each content repeats its own key until its own outcome is known", async () => {
  const a = await sent(A, "lost");
  const b = await sent(B, "lost");
  expect(await sent(B, yes)).toBe(b);
  expect(await sent(A, no(503))).toBe(a);
  expect(await sent(B, yes)).not.toBe(b);
  expect(await sent(A, yes)).toBe(a);
});

it.each([["confirmed", yes], ["409", no(409)], ["422", no(422)]] as const)("A, B, A: an A that was %s goes with a new key", async (_, answer) => {
  const a = await sent(A, "lost");
  await sent(B, "lost");
  expect(await sent(A, answer)).toBe(a);
  await sent(B, "lost");
  expect(await sent(A, yes)).not.toBe(a);
});

it("a 401 after B still says that the outcome of A is not known", async () => {
  await sent(A, "lost");
  await sent(B, yes);
  expect(await sendWithKey(operation, A, async () => no(401))).toMatchObject({ kind: "refused", unconfirmed: true });
});

it("the same content of another write has its own key", async () => {
  const a = await sent(A, "lost");
  expect(await sent(A, "lost", `${operation}:other`)).not.toBe(a);
  expect(await sent(A, "lost")).toBe(a);
});

it("remembers a limited number of writes: the longest unused is forgotten, one still being sent is not", async () => {
  let answer!: (value: AnyAnswer) => void;
  let openKey = "";
  const pending = sendWithKey(operation, { n: "open" }, (key) => { openKey = key; return new Promise<AnyAnswer>((resolve) => { answer = resolve; }); });
  const keys: string[] = [];
  for (let n = 0; n < MAX_REMEMBERED - 1; n += 1) keys.push(await sent({ n }, "lost"));
  expect(await sent({ n: 0 }, "lost")).toBe(keys[0]);
  await sent({ n: "one more" }, "lost");
  expect(await sent({ n: 0 }, "lost")).toBe(keys[0]);
  expect(await sent({ n: "open" }, "lost")).toBe(openKey);
  expect(await sent({ n: 1 }, "lost")).not.toBe(keys[1]);
  answer(yes);
  await pending;
});

it("remembers a limited size of content, and always the write being sent", async () => {
  const large = (name: string) => ({ name, fileBase64: "a".repeat(MAX_REMEMBERED_CHARS / 2) });
  const a = await sent(large("a"), "lost");
  expect(await sent(large("a"), "lost")).toBe(a);
  const b = await sent(large("b"), "lost");
  expect(await sent(large("b"), "lost")).toBe(b);
  expect(await sent(large("a"), yes)).not.toBe(a);
  await sent(large("b"), yes);
});

it("does not count the order of keys as a change", async () => {
  open({ a: 1, b: { c: 1, d: [1, 2] } });
  const first = await attempt("lost");
  open({ b: { d: [1, 2], c: 1 }, a: 1 });
  expect(await attempt("lost")).toBe(first);
  open({ b: { d: [2, 1], c: 1 }, a: 1 });
  expect(await attempt("lost")).not.toBe(first);
});

it("frees the key on a plain refusal", async () => {
  open({ a: 1 });
  const first = await attempt(no(422));
  expect(await attempt(no(422))).not.toBe(first);
});

it("keeps the key when a refusal follows an attempt whose answer was lost", async () => {
  open({ a: 1 });
  const first = await attempt("lost");
  for (const status of [401, 403, 429]) expect(await attempt(no(status))).toBe(first);
  expect(await attempt(yes)).toBe(first);
});

it.each([409, 422])("frees the key on a %i, also after a lost answer", async (status) => {
  open({ a: 1 });
  const first = await attempt("lost");
  expect(await attempt(no(status))).toBe(first);
  expect(await attempt(yes)).not.toBe(first);
});

it("a refusal does not free the key while another attempt with it is still open", async () => {
  open({ a: 1 });
  let answer!: (value: AnyAnswer) => void;
  let first = "";
  const pending = send((key) => { first = key; return new Promise<AnyAnswer>((resolve) => { answer = resolve; }); });
  expect(await attempt(no(429))).toBe(first);
  expect(await attempt("lost")).toBe(first);
  answer(yes);
  await pending;
  expect(await attempt(yes)).not.toBe(first);
});

it("a late answer to older content does not free the key of the new one", async () => {
  open({ a: 1 });
  let answer!: (value: AnyAnswer) => void;
  const pending = send(() => new Promise<AnyAnswer>((resolve) => { answer = resolve; }));
  open({ a: 2 });
  const second = await attempt("lost");
  answer(yes);
  await pending;
  expect(await attempt(yes)).toBe(second);
});

it("another session never gets the key, and nothing of the content is stored in the browser", async () => {
  observeSession(localStorage, "session-a", 1);
  open({ note: "tajna" });
  const first = await attempt("lost");
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("tajna");
  observeSession(localStorage, "session-b", 2);
  expect(await attempt("lost")).not.toBe(first);
});

it("keeps the key when the answer is not the expected one", async () => {
  open({ a: 1 });
  const used: string[] = [];
  const once = (expected: boolean) => send(async (key) => { used.push(key); return yes; }, { expected: () => expected });
  expect((await once(false)).kind).toBe("unconfirmed");
  expect((await once(true)).kind).toBe("done");
  await once(true);
  expect(used[1]).toBe(used[0]);
  expect(used[2]).not.toBe(used[0]);
});

it("a 429 says nothing was written only while no earlier outcome is unknown", async () => {
  const run = (answer: AnyAnswer | "lost") => sendWithKey(operation, { a: 1 }, async () => { if (answer === "lost") throw new TypeError("network"); return answer; });
  expect(await run(no(429))).toMatchObject({ kind: "refused", status: 429 });
  for (const unknown of ["lost", no(503)] as const) {
    expect(await run(unknown)).toEqual({ kind: "unconfirmed" });
    expect(await run(no(429))).toEqual({ kind: "unconfirmed" });
    expect(await run(no(429))).toEqual({ kind: "unconfirmed" });
    expect(await run(yes)).toMatchObject({ kind: "done" });
    expect(await run(no(429))).toMatchObject({ kind: "refused", status: 429 });
  }
});

it("a 429 for changed content is a plain refusal, also while the outcome of the old content is unknown", async () => {
  const run = (a: number, answer: AnyAnswer | "lost") => sendWithKey(operation, { a }, async () => { if (answer === "lost") throw new TypeError("network"); return answer; });
  await run(1, "lost");
  expect(await run(2, no(429))).toMatchObject({ kind: "refused", status: 429 });
});

it("a 429 stays unknown while another attempt with the key is still open", async () => {
  let answer!: (value: AnyAnswer) => void;
  const pending = sendWithKey(operation, { a: 1 }, () => new Promise<AnyAnswer>((resolve) => { answer = resolve; }));
  expect(await sendWithKey(operation, { a: 1 }, async () => no(429))).toEqual({ kind: "unconfirmed" });
  answer(yes);
  expect(await pending).toMatchObject({ kind: "done" });
});

it("answerWithKey gives back a plain 429, and throws one that follows an unknown outcome, with the key kept", async () => {
  const keys: string[] = [];
  const run = (answer: AnyAnswer) => answerWithKey(operation, { a: 1 }, async (key) => { keys.push(key); return answer; });
  const limited = no(429);
  expect(await run(limited)).toBe(limited);
  await run(no(503));
  await expect(run(limited)).rejects.toThrow("unknown");
  expect(await run(yes)).toBe(yes);
  expect(new Set(keys.slice(1)).size).toBe(1);
});

it("answerWithKey gives back the very answer or throws the very error, and keeps the key until the outcome is known", async () => {
  const keys: string[] = [];
  const run = (answer: AnyAnswer | Error, options?: Parameters<typeof answerWithKey>[3]) => answerWithKey(operation, { a: 1 }, async (key) => {
    keys.push(key);
    if (answer instanceof Error) throw answer;
    return answer;
  }, options);
  const lost = new TypeError("network");
  await expect(run(lost)).rejects.toBe(lost);
  const failed = no(503);
  expect(await run(failed)).toBe(failed);
  expect(await run(yes, { expected: () => false })).toBe(yes);
  expect(await run(yes)).toBe(yes);
  expect(new Set(keys).size).toBe(1);
  await run(yes);
  expect(keys[4]).not.toBe(keys[0]);
});

const FULL = {
  title: "Naslov", body: "Tekst", pinned: false, version: 1, groupId: null, participantIds: ["a", "b"],
  schedule: { from: "2030-01-01", to: null }, file: { name: "a.docx", size: 10, sha256: "aa" },
};
it.each([
  ["title", { title: "Naslov." }],
  ["body", { body: "Tekst " }],
  ["pinned", { pinned: true }],
  ["version", { version: 2 }],
  ["groupId", { groupId: "g" }],
  ["a left out field", { groupId: undefined }],
  ["an added participant", { participantIds: ["a", "b", "c"] }],
  ["the order of participants", { participantIds: ["b", "a"] }],
  ["a nested field", { schedule: { from: "2030-01-01", to: "2030-01-02" } }],
  ["the file name", { file: { ...FULL.file, name: "b.docx" } }],
  ["the file size", { file: { ...FULL.file, size: 11 } }],
  ["the file digest", { file: { ...FULL.file, sha256: "ab" } }],
])("a change of %s gives a new key while the first outcome is unknown", async (_, change) => {
  open(FULL);
  const first = await attempt("lost");
  open({ ...FULL });
  expect(await attempt("lost")).toBe(first);
  open({ ...FULL, ...change });
  expect(await attempt("lost")).not.toBe(first);
});

it.each([409, 422])("a %i discards the key of the same content, also after a lost answer", async (status) => {
  open(FULL);
  const first = await attempt("lost");
  expect(await attempt(no(status))).toBe(first);
  expect(await attempt(yes)).not.toBe(first);
});

it("refuses a file or a form as content, since two of them would read the same, and sends nothing", async () => {
  const form = new FormData();
  form.set("text", "a");
  for (const content of [new File(["a"], "a.docx"), { file: new Blob(["a"]) }, form, { bytes: new Uint8Array([1]) }]) {
    let sent = 0;
    await expect(answerWithKey(operation, content, async () => { sent += 1; return yes; })).rejects.toThrow(TypeError);
    expect(sent).toBe(0);
  }
});

it.each([400, 401, 403, 404, 413, 415])("a %i is a plain refusal at first; after an unknown outcome it says so, and the key stays", async (status) => {
  const keys: string[] = [];
  const run = (answer: AnyAnswer) => sendWithKey(operation, { a: 1 }, async (key) => { keys.push(key); return answer; });
  expect(await run(no(status))).not.toHaveProperty("unconfirmed");
  expect(await run(no(503))).toEqual({ kind: "unconfirmed" });
  for (let i = 0; i < 2; i += 1) expect(await run(no(status))).toMatchObject({ kind: "refused", status, unconfirmed: true });
  expect(await run(yes)).toMatchObject({ kind: "done" });
  expect(new Set(keys.slice(1)).size).toBe(1);
  expect(await run(no(status))).not.toHaveProperty("unconfirmed");
});

it.each([400, 401, 403, 404, 409, 413, 415, 422])("answerWithKey marks a %i only after an unknown outcome", async (status) => {
  const run = (answer: AnyAnswer) => answerWithKey(operation, { a: 1 }, async () => answer);
  const refused = no(status);
  expect(await run(refused)).toBe(refused);
  await run(no(503));
  expect(await run(refused)).toEqual({ ...refused, unconfirmed: true });
});

it.each([409, 422])("a %i after an unknown outcome says so, and the next attempt has a new key", async (status) => {
  const keys: string[] = [];
  const run = (answer: AnyAnswer) => sendWithKey(operation, { a: 1 }, async (key) => { keys.push(key); return answer; });
  await run(no(503));
  expect(await run(no(status))).toMatchObject({ kind: "refused", status, unconfirmed: true });
  expect(await run(no(status))).not.toHaveProperty("unconfirmed");
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

describe("a write whose screen lists what was written", () => {
  type Written = { ok: true; id: string };
  const shown = (...ids: string[]) => ({ shown: { ids: new Set(ids), idOf: (result: { ok: true }) => (result as Written).id } });
  const written = (id: string): Written => ({ ok: true, id });
  /** Sends `content`, the server gives the answers in order; returns the keys it saw. */
  const press = async (answers: AnyAnswer[], ids: string[], content: unknown = { body: "Da" }) => {
    const keys: string[] = [];
    const outcome = await sendWithKey(operation, content, async (key) => { keys.push(key); return answers[keys.length - 1] ?? no(500); }, shown(...ids));
    return { keys, outcome };
  };

  it("an answer about a record on screen before the key was first used is an earlier write: this press is sent once more, with a new key", async () => {
    const lost = await press([no(503)], ["m1"]);
    const again = await press([written("m1"), written("m2")], ["m1"]);
    expect(again.keys).toHaveLength(2);
    expect(again.keys[0]).toBe(lost.keys[0]);
    expect(again.keys[1]).not.toBe(lost.keys[0]);
    expect(again.outcome).toEqual({ kind: "done", result: written("m2") });
  });

  it("an answer about a record that came on screen after the lost attempt is that attempt: it is not written twice", async () => {
    const lost = await press([no(503)], []);
    const again = await press([written("m1"), written("m2")], ["m1"]);
    expect(again.keys).toEqual(lost.keys);
    expect(again.outcome).toEqual({ kind: "done", result: written("m1") });
  });

  it("an answer about a record that is not on screen is a success at once", async () => {
    expect(await press([written("m2")], ["m1"])).toMatchObject({ outcome: { kind: "done" }, keys: { length: 1 } });
  });

  it("a second answer about a record on screen is not a success and not a third write", async () => {
    const { keys, outcome } = await press([written("m1"), written("m1"), written("m3")], ["m1"]);
    expect(keys).toHaveLength(2);
    expect(outcome).toEqual({ kind: "unconfirmed" });
    const run = answerWithKey(operation, { body: "Da" }, async () => written("m1") as AnyAnswer, shown("m1"));
    await expect(run).rejects.toThrow("already on screen");
  });

  it("the attempt found on the refreshed list frees its key", async () => {
    const [first] = (await press([no(503)], ["m1"])).keys;
    releaseShown(operation, [{ id: "m1", content: { body: "Da" } }]);
    expect((await press([no(503)], ["m1"])).keys[0]).toBe(first);
    releaseShown(operation, [{ id: "m2", content: { body: "Hvala." } }]);
    releaseShown(`${operation}:other`, [{ id: "m2", content: { body: "Da" } }]);
    expect((await press([no(503)], ["m1", "m2"])).keys[0]).toBe(first);
    expect(releaseShown(operation, [{ id: "m1", content: { body: "Da" } }, { id: "m3", content: { body: "Da" } }])).toEqual([{ body: "Da" }]);
    expect(releaseShown(operation, [{ id: "m3", content: { body: "Da" } }])).toEqual([]);
    expect((await press([written("m4")], ["m1", "m2", "m3"])).keys[0]).not.toBe(first);
  });

  it("the list never frees a key while the write is being sent, nor one of a screen without a list", async () => {
    const keys: string[] = [];
    let answer!: (value: AnyAnswer) => void;
    const run = (write: () => AnyAnswer | Promise<AnyAnswer>, list = true) =>
      sendWithKey(operation, { body: "Da" }, async (key) => { keys.push(key); return write(); }, list ? shown() : undefined);
    await run(() => no(503));
    const sending = run(() => new Promise<AnyAnswer>((resolve) => { answer = resolve; }));
    releaseShown(operation, [{ id: "m1", content: { body: "Da" } }]);
    answer(no(503));
    await sending;
    await run(() => yes);
    expect(new Set(keys).size).toBe(1);
    await run(() => no(503), false);
    releaseShown(operation, [{ id: "m1", content: { body: "Da" } }]);
    await run(() => yes, false);
    expect(keys[4]).toBe(keys[3]);
  });
});
