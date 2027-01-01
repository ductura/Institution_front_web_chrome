import { getSchema } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { coreDocOf } from "../../lekta-core";
import { answerRules, type RulesAnswer, type RulesRequest } from "./rules-worker";
import { rulesRunner, type RulesWorker } from "./use-rules-while-writing";

const schema = getSchema(createEditorExtensionsV2());
const docOf = (words: string) =>
  schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Uvod" }] },
    { type: "paragraph", content: [{ type: "text", text: words }] },
  ] });
const rules = { wordMin: 50, wordMax: null, requiredSections: ["Zaključak"] };

const fakeWorker = () => {
  const sent: RulesRequest[] = [];
  const on: Record<string, (e: { data: RulesAnswer }) => void> = {};
  const terminate = vi.fn();
  const worker: RulesWorker = {
    postMessage: (m: RulesRequest) => void sent.push(m),
    addEventListener: (type: string, fn: (e: { data: RulesAnswer }) => void) => void (on[type] = fn),
    terminate,
  };
  return { worker, sent, terminate, answer: (data: RulesAnswer) => on.message!({ data }), fail: () => on.error!({ data: { id: 0, deviations: null } }) };
};

describe("answerRules", () => {
  it("counts the deviations, and answers null when the pass throws", () => {
    const doc = coreDocOf(docOf("Kratak tekst."));
    expect(answerRules({ id: 1, rules, doc }).deviations).toBeGreaterThan(0);
    expect(answerRules({ id: 2, rules, doc: null as never })).toEqual({ id: 2, deviations: null });
  });
});

describe("rulesRunner", () => {
  it("keeps one pass in flight, runs only the newest waiting one and drops a stale answer", () => {
    const w = fakeWorker();
    const done = vi.fn();
    const runner = rulesRunner(() => w.worker, done);
    for (const words of ["a", "b", "c"]) runner.run({ doc: coreDocOf(docOf(words)), rules });
    expect(w.sent).toHaveLength(1);
    w.answer({ id: 999, deviations: 7 });
    expect(done).not.toHaveBeenCalled();
    w.answer({ id: w.sent[0]!.id, deviations: 2 });
    expect(done).toHaveBeenLastCalledWith(rules, 2);
    expect(w.sent).toHaveLength(2);
    expect(JSON.stringify(w.sent[1]!.doc)).toContain('"c"');
    runner.stop();
    expect(w.terminate).toHaveBeenCalled();
  });

  it("goes quiet after the worker fails, without a main-thread fallback", () => {
    const w = fakeWorker();
    const start = vi.fn(() => w.worker);
    const done = vi.fn();
    const runner = rulesRunner(start, done);
    runner.run({ doc: coreDocOf(docOf("a")), rules });
    w.fail();
    runner.run({ doc: coreDocOf(docOf("b")), rules });
    expect(done).toHaveBeenLastCalledWith(rules, null);
    expect(w.terminate).toHaveBeenCalled();
    expect(start).toHaveBeenCalledTimes(1);
    expect(w.sent).toHaveLength(1);
  });

  it("answers null when the worker cannot start", () => {
    const done = vi.fn();
    rulesRunner(() => { throw new Error("no worker"); }, done).run({ doc: coreDocOf(docOf("a")), rules });
    expect(done).toHaveBeenCalledWith(rules, null);
  });
});
