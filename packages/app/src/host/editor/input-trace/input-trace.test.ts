import { describe, expect, it } from "vitest";
import { createInputTrace, keyClassOf, summarizeInputTrace, type InputTraceRow } from "./model";

// WEB-TRAG-DEV: the editor's input trace has the row shape and the summary of LAB-TRAG-ALAT, records only after
// start(), and keeps no character.
function setup() {
  const target = new EventTarget();
  let clock = 1000;
  const logged: InputTraceRow[] = [];
  const trace = createInputTrace(target, { now: () => clock, log: (r) => logged.push(r), webdriver: () => false, startedMessage: "started" });
  const fire = (type: string, init: Record<string, unknown> = {}, at = clock) => {
    clock = at;
    const e = new Event(type);
    Object.assign(e, init);
    target.dispatchEvent(e);
  };
  return { trace, logged, fire, target };
}

describe("input trace", () => {
  it("keyClassOf keeps only a class, never the character", () => {
    expect([keyClassOf("a"), keyClassOf("A"), keyClassOf("š"), keyClassOf("Shift"), keyClassOf("Enter"), keyClassOf("ArrowLeft"), keyClassOf("5")])
      .toEqual(["char", "upper", "char", "Shift", "Enter", "other", "char"]);
  });

  it("records nothing before start() and nothing after stop()", () => {
    const { trace, logged, fire } = setup();
    fire("keydown", { key: "a", code: "KeyA" });
    expect(logged).toEqual([]);
    expect(trace.start()).toBe("started");
    fire("keydown", { key: "a", code: "KeyA" });
    expect(logged).toHaveLength(1);
    trace.stop();
    fire("keydown", { key: "b", code: "KeyB" });
    expect(logged).toHaveLength(1);
  });

  it("times a typed text and never keeps what was typed", () => {
    const { trace, logged, fire } = setup();
    trace.start();
    fire("keydown", { key: "T", code: "KeyT", shiftKey: false }, 1100);
    fire("keyup", { key: "T", code: "KeyT" }, 1180);
    fire("keydown", { key: "e", code: "KeyE" }, 1300);
    fire("beforeinput", { inputType: "insertText", data: "tajna" }, 1301);
    fire("input", { inputType: "insertText", data: "tajna" }, 1302);
    const rows = JSON.parse(trace.izvoz()).redci as InputTraceRow[];
    expect(rows.map((r) => r.ev)).toEqual(["keydown", "keyup", "keydown", "beforeinput", "input"]);
    expect(rows[1]?.holdMs).toBe(80);
    expect(rows[2]?.gapMs).toBe(200);
    expect(rows[4]).toMatchObject({ len: 5, afterKey: "char" });
    const wire = JSON.stringify(rows) + JSON.stringify(logged) + trace.izvoz();
    expect(wire).not.toMatch(/tajna/);
    expect(wire).not.toMatch(/"key"|"data"/);
    expect(trace.sazetak()).toMatchObject({ chars: 5, keydowns: 2, untrusted: 5, minGapMs: 200, upperWithoutShift: 1, inputsWithoutKey: 0 });
  });

  it("counts text inserted with no key before it, and pastes", () => {
    const { trace, fire } = setup();
    trace.start();
    fire("input", { inputType: "insertText", data: "x" });
    fire("paste", {});
    expect(trace.stop()).toMatchObject({ inputsWithoutKey: 1, pastes: 1, chars: 1 });
  });

  it("dispose takes the listeners off", () => {
    const { trace, logged, fire } = setup();
    trace.start();
    trace.dispose();
    fire("keydown", { key: "a", code: "KeyA" });
    expect(logged).toEqual([]);
  });

  it("the summary is the one of an empty trace without a verdict", () => {
    expect(summarizeInputTrace([])).toEqual({ chars: 0, keydowns: 0, untrusted: 0, minGapMs: null, medianGapMs: null, instantHoldShare: null, upperWithoutShift: 0, inputsWithoutKey: 0, pastes: 0, mouseMovesBeforeFirstKey: 0 });
  });
});
