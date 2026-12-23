// @vitest-environment jsdom
// ARH-S9b: a plan step sent again after a lost answer repeats its requestKey, so it is written once; the same decision
// in the next round is another step. Invented ids and texts only.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SharedPlan } from "./SharedPlan";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Sent = { kind: string; state: string; text?: string; requestKey: string };
type Step = { seq: number; kind: string; state: string; text: string | null };
const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => (operation: string, input: unknown) => operation === "profile.me.get"
  ? Promise.resolve({ ok: true, body: { sessionTag: "test-session-plan" } }) : api(operation, input) }));

const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
let steps: Record<string, Step[]>;
let sent: (Sent & { itemId: string })[];
let answers: ("lost" | "stored-lost" | "other" | number)[];
const response = (seq: number): Step => ({ seq, kind: "response", state: "kept", text: null });

beforeEach(() => {
  steps = { a: [response(1)], b: [response(1)] };
  sent = [];
  answers = [];
  api.mockReset().mockImplementation(async (operation: string, input: { params: { itemId: string }; body: Sent }) => {
    if (operation === "work.revision-plans.get") return { ok: true, body: { plans: [{ id: "p", revision: 3, items:
      Object.entries(steps).map(([id, own], i) => ({ id, position: i + 1, text: "Stavka " + id, nodeId: null, steps: [...own] })) }] } };
    const { itemId } = input.params;
    sent.push({ ...input.body, itemId });
    const answer = answers.shift() ?? 201;
    if (answer === "lost") throw new TypeError("network");
    if (typeof answer === "number" && answer !== 201) return { ok: false, status: answer };
    const step = { seq: steps[itemId]!.length + 1, kind: input.body.kind, state: input.body.state, text: input.body.text ?? null };
    if (answer === "other") return { ok: true, status: 201, body: { ...step, text: "Drugi tekst." } };
    steps[itemId]!.push(step);
    if (answer === "stored-lost") throw new TypeError("network");
    return { ok: true, status: 201, body: step };
  });
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); });

const click = (label: string, within: Element = host) =>
  act(async () => { [...within.querySelectorAll("button")].find((b) => b.textContent?.includes(label))!.click(); });
const item = (position: number) => host.querySelector(`details[data-position="${position}"]`)!;
/** Every test has its own document: the keys live as long as the module. */
async function open(documentId: string) {
  await act(async () => { root.render(h(SharedPlan, { documentId, role: "teacher" })); });
  await click("Zajednički plan");
}
async function giveBack(position: number, text: string) {
  const field = item(position).querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("Vrati na doradu", item(position));
}
const keys = () => sent.map((s) => s.requestKey);

it("keeps the key after a lost answer, a 5xx and an answer about another step, until the step is saved", async () => {
  answers = ["lost", 503, "other"];
  await open("d1");
  for (let i = 0; i < 4; i += 1) {
    if (i > 0) await click("Osvježi plan");
    await giveBack(1, "Nedostaje godina.");
  }
  expect(host.querySelector("[role=alert]")).toBeNull();
  expect(steps.a).toHaveLength(2);
  expect(sent).toHaveLength(4);
  expect(new Set(keys()).size).toBe(1);
});

it("the same decision in the next round is a new step with a new key, even when the first answer was lost", async () => {
  answers = ["stored-lost"];
  await open("d2");
  await giveBack(1, "Nedostaje godina.");
  steps.a!.push(response(3));
  await click("Osvježi plan");
  await giveBack(1, "Nedostaje godina.");
  expect(sent.map(({ requestKey: _, ...body }) => body)).toEqual(Array(2).fill({ itemId: "a", kind: "decision", state: "returned", text: "Nedostaje godina." }));
  expect(keys()[1]).not.toBe(keys()[0]);
  expect(steps.a).toHaveLength(4);
});

it("other text, another item and the same text after a 409 or a 422 go out with a new key", async () => {
  answers = ["lost", "lost", "lost", 409, 422];
  await open("d3");
  const tries: [number, string][] = [[1, "Prva."], [2, "Prva."], [1, "Druga."], [1, "Druga."], [1, "Druga."], [1, "Druga."]];
  for (const [index, [position, text]] of tries.entries()) {
    if (index > 0) await click("Osvježi plan");
    await giveBack(position, text);
  }
  const [first, other, changed, conflict, refused, saved] = keys();
  expect(conflict).toBe(changed);
  expect(new Set([first, other, changed, refused, saved]).size).toBe(5);
});
