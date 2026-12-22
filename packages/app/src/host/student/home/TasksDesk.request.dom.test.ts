// @vitest-environment jsdom
// NF-S-PRODULJ-WEB: the desk's row opens the extension request with its details, for a task still open only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Ogledne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({
  default: (props: { assignmentId: string; kind: string; dueAt: string }) => h("div", { "data-testid": "produljenje-panel", "data-id": props.assignmentId, "data-kind": props.kind, "data-due": props.dueAt }),
}));
import { Row } from "./TasksDesk";
import type { TaskRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const row = (kind: TaskRow["kind"]): TaskRow => ({
  id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81", title: "Ogledni esej", course: "Ogledni kolegij", dueAt: "2099-01-10T22:59:00.000Z",
  kind, extended: false, practice: false,
} as unknown as TaskRow);

async function mount(r: TaskRow) {
  const host = document.createElement("ul");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(Row, { row: r, now: Date.parse("2026-12-10T10:00:00.000Z"), base: "/aplikacija" as never })); });
  const more = host.querySelector<HTMLButtonElement>("button[aria-expanded]");
  if (more) await act(async () => more.click());
  return host;
}

describe("the desk row's request (NF-S-PRODULJ-WEB)", () => {
  it("opens the extension request with the details of an open task", async () => {
    for (const kind of ["zadatak", "rad"] as const) {
      const host = await mount(row(kind));
      const panel = host.querySelector('[data-testid="produljenje-panel"]');
      expect(panel?.getAttribute("data-kind")).toBe("extension");
      expect(panel?.getAttribute("data-id")).toBe("8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81");
      expect(panel?.getAttribute("data-due")).toBe("2099-01-10T22:59:00.000Z");
      act(() => root?.unmount());
      root = undefined;
      document.body.innerHTML = "";
    }
  });
  it("asks for a late submission once the deadline has passed, also when the work's state is not known (ARH-E1)", async () => {
    for (const unknown of [false, true]) {
      const host = await mount({ ...row("rad"), dueAt: "2026-11-01T22:59:00.000Z", unknown } as TaskRow);
      expect(host.querySelector('[data-testid="produljenje-panel"]')?.getAttribute("data-kind")).toBe("late_exception");
      act(() => root?.unmount());
      root = undefined;
      document.body.innerHTML = "";
    }
  });
  it("says the state is not known instead of „not started”, and never late, when the states read failed (DIZ-ZADACI-STATUS)", async () => {
    const host = await mount({ ...row("zadatak"), dueAt: "2026-11-01T22:59:00.000Z", unknown: true } as TaskRow);
    expect(host.textContent).toContain("Stanje rada trenutno nije poznato");
    expect(host.textContent).not.toContain("Rad još nije započet");
    expect(host.querySelector('[data-tone="late"]')).toBeNull();
  });
  it("does not offer it for a task already submitted", async () => {
    const host = await mount(row("predano"));
    expect(host.querySelector('[data-testid="produljenje-panel"]')).toBeNull();
  });
});
