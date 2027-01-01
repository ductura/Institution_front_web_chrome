// @vitest-environment jsdom
// EF-14: the student's reflection beside its submission, in the teacher's history. The server's own vectors, invented data.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { stubCall, type LooseReply } from "../../../shared/api-call-stub";
import type { HistoryCall } from "./contract";
import { ASSIGNMENT, FAKE_EVENTS, STUDENT } from "./fake-port";
import { clientHistoryCall } from "./port";
import SubmissionHistory from "./SubmissionHistory";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const body = (name: string) => (vectors as { route: string; name: string; response: { body: unknown } }[])
  .find((v) => v.route === "teacher.submission-reflections.get" && v.name === name)!.response.body;
const ok = (value: unknown): LooseReply => ({ ok: true, status: 200, body: value });
const FIRST = { ...FAKE_EVENTS[0]!, revision: 12 };

describe("the reflection in the teacher's history", () => {
  let root: Root;
  let host: HTMLElement;
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const mount = async (reflections: LooseReply, events: readonly unknown[] = [FIRST, { ...FAKE_EVENTS[1]!, revision: 12 }], hidden = false) => {
    const asked = vi.fn();
    const threadsOf = vi.fn();
    const call = clientHistoryCall(stubCall<HistoryCall>(async (id, input) => {
      asked(id, input);
      if (id === "teacher.submission-contents.get") return { ok: false, status: 404 };
      if (id === "teacher.submission-reflections.get") return reflections;
      if (id === "teacher.submission-history-third.get") return ok({ withheld: true, events });
      return hidden ? { ok: false, status: 503 } : ok({ events });
    }));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(createElement(SubmissionHistory, { call, assignmentId: ASSIGNMENT, studentId: STUDENT, threadsOf })));
    await act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
    return { asked, threadsOf };
  };
  const shown = () => [...host.querySelectorAll('[data-testid="submission-reflection"]')];

  it("stands on its submission only, and counts the comments when the history names no document", async () => {
    const { asked, threadsOf } = await mount(ok(body("listed")));
    expect(asked).toHaveBeenCalledWith("teacher.submission-reflections.get", { params: { assignmentId: ASSIGNMENT, studentId: STUDENT }, query: undefined, body: undefined });
    expect(shown()).toHaveLength(1);
    expect(shown()[0]!.closest("[data-event]")!.getAttribute("data-event")).toBe("submission");
    expect(shown()[0]!.textContent).toBe("Osvrt uz predajuPreradio sam uvod i dodao dva izvora.Povezani komentari: 2");
    expect(threadsOf).not.toHaveBeenCalled();
  });

  it("is there with hidden names too", async () => {
    const { reflections } = body("names-hidden") as { reflections: { attempt: number; revision: number; text: string }[] };
    const { attempt, revision, text } = reflections[0]!;
    await mount(ok({ reflections }), [{ kind: "submission", attempt, revision, receipt: null, submissionId: FIRST.submissionId }], true);
    expect(shown()).toHaveLength(1);
    expect(shown()[0]!.textContent).toContain(text);
  });

  it.each([404, 403])("a refusal (%i) leaves the history as it was", async (status) => {
    await mount({ ok: false, status });
    expect(host.querySelectorAll("[data-event]")).toHaveLength(2);
    expect(host.textContent).not.toMatch(/osvrt/i);
  });

  it("a failed read is said beside the history", async () => {
    await mount({ ok: false, status: 503 });
    expect(host.querySelectorAll("[data-event]")).toHaveLength(2);
    expect(host.textContent).toContain("Osvrt uz predaju trenutačno se ne može učitati.");
  });
});
