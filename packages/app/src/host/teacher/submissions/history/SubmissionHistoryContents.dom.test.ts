// @vitest-environment jsdom
// TEH-54: the list of what each submission was made of, in the teacher's history. The server's own vectors, invented data.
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
  .find((v) => v.route === "teacher.submission-contents.get" && v.name === name)!.response.body;
const ok = (value: unknown): LooseReply => ({ ok: true, status: 200, body: value });
const FIRST = { ...FAKE_EVENTS[0]!, revision: 12 };

describe("the elements of a submission in the teacher's history", () => {
  let root: Root;
  let host: HTMLElement;
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const mount = async (contents: LooseReply, events: readonly unknown[] = [FIRST], hidden = false) => {
    const asked = vi.fn();
    const call = clientHistoryCall(stubCall<HistoryCall>(async (id, input) => {
      asked(id, input);
      if (id === "teacher.submission-contents.get") return contents;
      if (id === "teacher.submission-history-third.get") return ok({ withheld: true, events });
      return hidden ? { ok: false, status: 503 } : ok({ events });
    }));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(createElement(SubmissionHistory, { call, assignmentId: ASSIGNMENT, studentId: STUDENT })));
    await act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
    return asked;
  };
  const lists = () => [...host.querySelectorAll('[data-testid="submission-contents"]')];

  it("asks for this student's work and shows the list on the submission only", async () => {
    const asked = await mount(ok(body("listed")), [FIRST, { ...FAKE_EVENTS[1]!, revision: 12 }]);
    expect(asked).toHaveBeenCalledWith("teacher.submission-contents.get", { params: { assignmentId: ASSIGNMENT, studentId: STUDENT }, query: undefined, body: undefined });
    expect(lists()).toHaveLength(1);
    expect(lists()[0]!.closest("[data-event]")!.getAttribute("data-event")).toBe("submission");
    expect(lists()[0]!.textContent).toContain("Crtež tlocrt.dwg, verzija 3");
  });

  it("with hidden names gives each element its kind and place, never a file name", async () => {
    await mount(ok(body("names-hidden")), [{ kind: "submission", attempt: 1, revision: 12, receipt: null, submissionId: FIRST.submissionId }], true);
    expect([...lists()[0]!.querySelectorAll("b")].map((b) => b.textContent)).toEqual(["Slika 1", "Crtež 1", "Skup podataka 1", "Upitnik 1"]);
  });

  it.each([404, 403])("a refusal (%i) leaves the history as it was", async (status) => {
    await mount({ ok: false, status });
    expect(host.querySelectorAll("[data-event]")).toHaveLength(1);
    expect(host.textContent).not.toMatch(/element/i);
  });

  it("a failed read is said beside the history, with a new attempt", async () => {
    await mount({ ok: false, status: 503 });
    expect(host.querySelectorAll("[data-event]")).toHaveLength(1);
    expect(host.textContent).toContain("Popis elemenata predaje trenutačno se ne može učitati.");
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "Pokušaj ponovno")).toBe(true);
  });
});
