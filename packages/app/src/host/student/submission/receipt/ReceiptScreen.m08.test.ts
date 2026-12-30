// @vitest-environment jsdom
// POKRET-M08 on step 5 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M08): the receipt says "Predano"
// only with the server's confirmed submission, follows the data it was given, and opened again is the same page.
// Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import ReceiptScreen from "./ReceiptScreen";
import { receiptText as t } from "./messages.hr";

const saved = vi.fn();
vi.mock("../../../../../../../src/components/editor/EarlierDraft", () => ({ downloadBlob: (...args: unknown[]) => saved(...args) }));
const signIn = vi.fn();
vi.mock("../../../../../../../src/client/api", async (actual) => ({ ...(await actual<object>()), goToSignIn: (...args: unknown[]) => signIn(...args) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HEX = "0123456789abcdef".repeat(4);
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const RECEIPT = {
  kind: "potvrdeno",
  receipt: { payload: {
    submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13", assignmentId: ASSIGNMENT, requestedAt: "2026-11-12T20:15:00.123456Z",
    dueAt: "2026-11-12T22:00:00.000000Z", signedAt: "2026-11-12T20:16:00.000000Z", afterDeadline: false,
    evidenceRecord: "continuous", artifactSha256: HEX, revision: 3, assignmentVersion: 1,
  } },
} as unknown as Extract<ReceiptRead, { kind: "potvrdeno" }>;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });

async function render(element: ReturnType<typeof createElement>) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(element));
  await settle();
  return host;
}
const screen = (props: Partial<Parameters<typeof ReceiptScreen>[0]> = {}) =>
  createElement(ReceiptScreen, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ...props });
const link = (name: string) => [...host!.querySelectorAll("a")].find((a) => a.textContent === name)!;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  saved.mockReset();
  signIn.mockReset();
});

const heading = () => host!.querySelector("h1, h2")?.textContent ?? "";

it("M08: 'Predano' is said only with the server's signed receipt, never while it waits, fails or holds none", async () => {
  for (const read of [{ kind: "none" }, { kind: "error" }, { kind: "loading" }, { kind: "ceka", revision: 3, requestedAt: "2026-11-12T20:15:00.123456Z" }] as const) {
    const el = await render(screen({ read }));
    expect(el.textContent).not.toMatch(/Predano/);
    expect(el.querySelector("#sb-save")).toBeNull();
    expect(el.textContent).not.toContain(t.verifyScope);
    expect(el.textContent).not.toContain(t.saveCheck);
    act(() => root?.unmount());
    host?.remove();
  }
  const el = await render(screen());
  expect(heading()).toMatch(/^Predano /);
  expect(el.textContent).not.toContain(t.empty);
});

it("M08: opened again, the receipt is the same page, drawn from the same data, with nothing new to announce", async () => {
  // React's own ids differ from one mount to the next; nothing else may.
  const page = (el: HTMLElement) => el.innerHTML.replace(/_r_[0-9a-z]+_/g, "_r_");
  const first = page(await render(screen()));
  act(() => root?.unmount());
  host?.remove();
  const again = await render(screen());
  expect(page(again)).toBe(first);
  expect([...again.querySelectorAll("[role=alert]")].map((el) => el.textContent)).toEqual([""]);
  // Late is said from the data the server signed, not from the page.
  act(() => root?.unmount());
  host?.remove();
  const late = { ...RECEIPT, receipt: { payload: { ...RECEIPT.receipt.payload, afterDeadline: true } } } as typeof RECEIPT;
  await render(screen({ read: late }));
  expect(heading()).toMatch(/, nakon roka$/);
});

it("ARH-G5: checking on a submission that waits for its receipt reads it again, not only its own address", async () => {
  const onRetry = vi.fn();
  await render(screen({ read: { kind: "ceka", revision: 3, requestedAt: "2026-11-12T20:15:00.123456Z" }, onRetry }));
  act(() => link(t.check).click());
  expect(onRetry).toHaveBeenCalledTimes(1);
});
