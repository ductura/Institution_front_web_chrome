// @vitest-environment jsdom
// STE-RAZ-1: what was agreed in the minutes goes into "Moj plan". Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installFakePlanServer, settlePlans, type FakePlanServer } from "../home/plan-fake.test-support";
import Agreements, { stepsOfAgreement } from "./Agreements";
import { interviewMessages as text } from "./messages.hr";
import type { AgreementsRead } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TASK = "11111111-1111-4111-8111-111111111111";
const READY: AgreementsRead = {
  kind: "ready",
  items: [{ id: "r1", heldOn: "2026-11-10", topic: "Ogledna tema", agreed: "- Dopuniti uvod.\n- Provjeriti literaturu.", disputed: false }],
};

describe("Agreements of the talk", () => {
  let root: Root;
  let host: HTMLDivElement;
  let server: FakePlanServer;
  beforeEach(() => { server = installFakePlanServer(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  const render = async (read: () => Promise<AgreementsRead>, held = true) => {
    await act(async () => { root.render(h(Agreements, { read, documentId: "doc-1", assignmentId: TASK, held })); });
    await act(settlePlans);
  };
  const buttons = () => [...host.querySelectorAll("button")];

  it("splits the lines, leaves out list marks and keeps a leading date", () => {
    expect(stepsOfAgreement("1. Uvod\n\n* Uvod\n10. 12. predati nacrt")).toEqual(["Uvod", "10. 12. predati nacrt"]);
  });

  it("adds one agreed line to the plan and then marks it as there", async () => {
    await render(async () => READY);
    await act(async () => { buttons()[0]!.click(); });
    await act(settlePlans);
    expect(server.steps(TASK).map((s) => s.text)).toEqual(["Dopuniti uvod."]);
    expect(host.textContent).toContain(text.inPlan);
    expect(buttons()).toHaveLength(1);
  });

  it("says when the plan was not saved, and sends it again on the next press", async () => {
    await render(async () => READY);
    server.fail("put", 503);
    await act(async () => { buttons()[0]!.click(); });
    await act(settlePlans);
    expect(host.textContent).toContain(text.planUnsaved);
    expect(host.textContent).not.toContain(text.inPlan);
    await act(async () => { buttons()[0]!.click(); });
    await act(settlePlans);
    expect(server.steps(TASK)).toHaveLength(1);
    expect(host.textContent).not.toContain(text.planUnsaved);
  });

  it("shows loading, a read error with retry, and the empty state only after the talk", async () => {
    await render(() => new Promise(() => {}));
    expect(host.textContent).toContain(text.agreedLoading);
    const read = vi.fn<() => Promise<AgreementsRead>>().mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValue({ kind: "ready", items: [] });
    await render(read);
    expect(host.textContent).toContain(text.agreedUnavailable);
    await act(async () => { buttons().find((b) => b.textContent === text.retry)!.click(); });
    expect(host.textContent).toContain(text.agreedEmpty);
    await render(read, false);
    expect(host.textContent).toBe("");
  });

  it("offers nothing to add from a record the student objected to", async () => {
    await render(async () => ({ kind: "ready", items: [{ ...(READY as Extract<AgreementsRead, { kind: "ready" }>).items[0]!, disputed: true }] }));
    expect(buttons()).toHaveLength(0);
    expect(host.textContent).toContain(text.agreedDisputed);
  });
});
