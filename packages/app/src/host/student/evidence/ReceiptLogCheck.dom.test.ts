// @vitest-environment jsdom
// EVID-KLIJENT-PROVJERA-WEB: the section on the receipt page asks nothing until the student starts
// the check, then says the browser's own result; a problem is an alert with the next step.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ReceiptRead } from "../../../../../../src/components/predaja/ReceiptPanel";
import ReceiptScreen from "../submission/receipt/ReceiptScreen";
import ReceiptLogCheck, { resultLines } from "./ReceiptLogCheck";
import type { LogCheck } from "./log-check";
import { logCheckText as t } from "./messages.hr";

const signIn = vi.fn();
vi.mock("../../../../../../src/client/api", async (actual) => ({ ...(await actual<object>()), goToSignIn: (...args: unknown[]) => signIn(...args) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; signIn.mockReset(); });

function mount(element: ReturnType<typeof createElement>) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(element));
  return host;
}

const button = (el: HTMLElement) => [...el.querySelectorAll("button")].find((b) => b.textContent?.includes(t.run) || b.textContent?.includes(t.again))!;
const result = (el: HTMLElement) => el.querySelector<HTMLElement>("[data-testid=log-check-result]")!;

async function press(el: HTMLElement) {
  await act(async () => { button(el).click(); await Promise.resolve(); });
}

describe("ReceiptLogCheck", () => {
  it("checks only when asked, with the receipt it was given", async () => {
    const check = vi.fn(async (): Promise<LogCheck> => ({ kind: "verified", continued: false }));
    const el = mount(createElement(ReceiptLogCheck, { receipt: { demo: 1 }, check }));
    expect(check).not.toHaveBeenCalled();
    expect(result(el).textContent).toBe("");
    await press(el);
    expect(check).toHaveBeenCalledWith({ demo: 1 });
    expect(result(el).getAttribute("role")).toBe("status");
    expect(result(el).textContent).toContain(t.verified);
    expect(result(el).textContent).toContain(t.first);
    // Daniel 9. 12.: the verdict is toned light blue and carries a mark hidden from readers; the words say it.
    expect(result(el).querySelector("[data-tone=ok]")?.textContent).toContain(t.verified);
    expect(result(el).querySelector("[aria-hidden=true]")?.textContent).toBe("✓");
    expect(button(el).textContent).toContain(t.again);
  });

  it("says a problem as an alert with the next step", async () => {
    const el = mount(createElement(ReceiptLogCheck, { receipt: {}, check: async () => ({ kind: "problem", part: "consistency" }) as LogCheck }));
    await press(el);
    expect(result(el).getAttribute("role")).toBe("alert");
    expect(result(el).textContent).toContain(t.consistency);
    expect(result(el).textContent).toContain(t.problemNext);
    expect(result(el).querySelector("[data-tone=bad]")?.textContent).toContain(t.consistency);
  });

  it("sends a signed-out student to sign in and shows no result", async () => {
    const el = mount(createElement(ReceiptLogCheck, { receipt: {}, check: async () => ({ kind: "signedOut" }) as LogCheck }));
    await press(el);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(result(el).textContent).toBe("");
  });

  it("has words for every result", () => {
    const all: LogCheck[] = [
      { kind: "verified", continued: true }, { kind: "pending" }, { kind: "unsupported" }, { kind: "unavailable" },
      ...(["receipt", "receiptKey", "checkpoint", "inclusion", "consistency"] as const).map((part) => ({ kind: "problem", part }) as LogCheck),
    ];
    for (const r of all) for (const line of resultLines(r)) expect(line.trim().length).toBeGreaterThan(10);
  });

  it("is on the receipt page of a signed receipt", () => {
    const read = {
      kind: "potvrdeno",
      receipt: { payload: {
        submissionId: "00000000-0000-4000-8000-000000000001", assignmentId: "00000000-0000-4000-8000-0000000000a1",
        requestedAt: "2026-12-03T10:00:00.000000Z", dueAt: "2026-12-20T22:00:00.000000Z", signedAt: "2026-12-03T10:00:00.000000Z",
        afterDeadline: false, evidenceRecord: "continuous", artifactSha256: "ab".repeat(32), revision: 3, assignmentVersion: 1,
      }, payloadDigestSha256: "cd".repeat(32) },
    } as unknown as ReceiptRead;
    const el = mount(createElement(ReceiptScreen, { read, retryHref: "/r", workHref: "/w", homeHref: "/" }));
    expect(el.querySelector("#sb-log-check")?.textContent).toContain(t.title);
    const none = mount(createElement(ReceiptScreen, { read: { kind: "none" } as ReceiptRead, retryHref: "/r", workHref: "/w", homeHref: "/" }));
    expect(none.querySelector("#sb-log-check")).toBeNull();
  });
});
