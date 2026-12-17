// @vitest-environment jsdom
// NF2-P21: the recovery offer is a status region that exists before its text, so a screen reader
// announces the offer when it comes, and the region stays (empty) when there is nothing or it is hidden.
// The journal scope, the session watch and the device copies are fakes; every text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const copies = vi.hoisted(() => ({ scope: "s-1", list: [] as { key: string; copy: { assignmentId: string; at: number; text: string | null } }[] }));

vi.mock("@/components/editor/EditorPage.scope", () => ({
  readJournalScope: vi.fn(async () => ({ kind: "scope", scope: "s-1", session: { tag: "t-1", at: 1 } })),
}));
vi.mock("@/client/session-end", () => ({ watchSessionEnd: () => ({ ended: () => false, close: () => {} }) }));
vi.mock("@/components/shell/SessionObserver", () => ({ default: () => null }));
vi.mock("@/client/session-marks", async (real) => ({ ...(await real<object>()), hasEnded: () => false }));
vi.mock("./recovery", () => ({
  copyStorage: () => ({}) as Storage,
  dropExpiredExitCopies: () => copies.list.length,
  readExitCopies: (_store: Storage, scope: string) => scope === copies.scope ? copies.list : [],
}));

import { readJournalScope } from "@/components/editor/EditorPage.scope";
import { RecoveryOffer } from "./RecoveryOffer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("RecoveryOffer", () => {
  let root: Root | undefined;
  afterEach(() => { vi.clearAllMocks(); act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; copies.list = []; copies.scope = "s-1"; });

  const mount = async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(RecoveryOffer, { base: "/aplikacija" as never })); });
    return host;
  };
  const region = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-recovery-offer]");

  it("draws an empty status region when the device keeps no copy", async () => {
    const host = await mount();
    expect(region(host)?.getAttribute("role")).toBe("status");
    expect(region(host)?.textContent).toBe("");
    expect(region(host)?.className).toBe("");
  });

  it("SIG-ODJAVA-WEB: offers nothing when the device keeps copies only for another journal scope", async () => {
    copies.list = [{ key: "k-1", copy: { assignmentId: "a-1", at: Date.UTC(2026, 10, 25, 9), text: "Izmišljeni tekst." } }];
    copies.scope = "s-2";
    const host = await mount();
    expect(region(host)?.textContent).toBe("");
  });

  const reconnect = () => act(async () => { window.dispatchEvent(new Event("online")); });

  it("recovers after an offline reload and stops listening once the offer is resolved", async () => {
    copies.list = [{ key: "k-1", copy: { assignmentId: "a-1", at: 1, text: null } }];
    vi.mocked(readJournalScope).mockResolvedValueOnce({ kind: "unavailable", offline: true });
    const host = await mount();
    expect(region(host)?.textContent).toBe("");
    await reconnect();
    expect(region(host)?.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a-1");
    await reconnect();
    expect(readJournalScope).toHaveBeenCalledTimes(2);
  });

  it("coalesces reconnections during a pending read and never offers another person's copy", async () => {
    copies.scope = "s-2";
    copies.list = [{ key: "k-2", copy: { assignmentId: "a-2", at: 1, text: null } }];
    let finish!: () => void;
    vi.mocked(readJournalScope).mockReturnValueOnce(new Promise((resolve) => {
      finish = () => resolve({ kind: "unavailable" });
    }));
    const host = await mount();
    await reconnect();
    await reconnect();
    expect(readJournalScope).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(readJournalScope).toHaveBeenCalledTimes(2);
    expect(region(host)?.textContent).toBe("");
  });

  it("does not retry after unmount or a definitive sign-out", async () => {
    copies.list = [{ key: "k-1", copy: { assignmentId: "a-1", at: 1, text: null } }];
    vi.mocked(readJournalScope).mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce({ kind: "signedOut" });
    await mount();
    act(() => root?.unmount());
    const host = await mount();
    await reconnect();
    expect(readJournalScope).toHaveBeenCalledTimes(2);
    expect(region(host)?.textContent).toBe("");
  });

  it("fills the same region with the offer, and empties it again when hidden", async () => {
    copies.list = [{ key: "k-1", copy: { assignmentId: "a-1", at: Date.UTC(2026, 10, 25, 9), text: "Izmišljeni tekst." } }];
    const host = await mount();
    const status = region(host)!;
    expect(status.getAttribute("role")).toBe("status");
    expect(status.textContent).toContain("Na ovom uređaju čuva se Vaš tekst od prethodne odjave.");
    expect(status.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a-1");
    expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
    const hide = [...status.querySelectorAll("button")].find((b) => b.textContent === "Sakrij obavijest")!;
    await act(async () => { hide.click(); });
    expect(region(host)).toBe(status);
    expect(status.textContent).toBe("");
  });
});
