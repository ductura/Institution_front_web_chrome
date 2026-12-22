// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { observeSession } from "@/client/session-marks";
import { answerWithKey, useRequestKey } from "./request-key";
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

it("frees the key when the content changes, not when it is typed and undone", async () => {
  open({ a: 1, b: undefined });
  const first = await attempt("lost");
  open({ a: 2 });
  open({ a: 1 });
  expect(await attempt("lost")).toBe(first);
  open({ a: 2 });
  const second = await attempt("lost");
  expect(second).not.toBe(first);
  open({ a: 1 });
  expect(await attempt("lost")).not.toBe(first);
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
