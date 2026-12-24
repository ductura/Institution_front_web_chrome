// @vitest-environment jsdom
// NZ-16 on the screen: the "Zadatak" select takes the focus only on a page opened by a choice in it, and the
// note about students' names stands beside the package actions. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import Merlin from "./Merlin";
import { merlinMessages as t } from "./messages.hr";
import { POLL_MS, type MerlinData, type MerlinPort, type MerlinRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = Date.parse("2026-11-24T10:00:00Z");
const SENT: MerlinRow = {
  familyName: "Oglednić", givenName: "Ana", submitted: true, submittedMinute: "2026-11-05T09:30:00Z", afterDeadline: false,
  pdfName: "izmisljenic_esej.pdf", pdfSha256: "a".repeat(64), docxName: "izmisljenic_esej.docx", docxSha256: "b".repeat(64),
};
const DATA: MerlinData = {
  rows: [SENT], extensionReasons: [],
  assignments: [
    { id: "a1", title: "Ogledni esej", workType: "essay", dueAt: "2026-11-01T22:59:00.000Z" },
    { id: "a2", title: "Ogledni završni", workType: "bachelor_thesis", dueAt: "2099-01-01T00:00:00.000Z" },
  ],
};
const port: MerlinPort = {
  requestPackage: async () => ({ kind: "nepoznato" }) as never,
  readPackage: async () => ({ kind: "nepoznato" }),
  leaveFor: () => {},
  csvPath: (id) => `/csv/${id}`,
};

describe("Merlin focus and personal-data note (NZ-16)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.restoreAllMocks(); vi.useRealTimers(); });

  async function mount(props: { data?: MerlinData; port?: MerlinPort; focusChooser?: boolean; onChoose?: (id: string) => void }) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(Merlin, { assignmentId: "a1", data: DATA, port, now: () => NOW, ...props })); });
    return host;
  }

  async function queueExport() {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    const requestPackage = vi.fn<MerlinPort["requestPackage"]>().mockResolvedValue({ kind: "zatrazeno", id: "p1", state: "queued" });
    const readPackage = vi.fn<MerlinPort["readPackage"]>().mockImplementation(async () => ({ kind: "paket", pkg: { id: "p1", state: "queued" } } as const));
    const host = await mount({ port: { ...port, requestPackage, readPackage } });
    await act(async () => { [...host.querySelectorAll("button")].find((button) => button.textContent === t.prepare)!.click(); });
    expect(readPackage).toHaveBeenCalledTimes(1);
    return { hidden, online, requestPackage, readPackage };
  }

  it("defers a queued export while hidden or offline and resumes once, without requesting another ZIP", async () => {
    const { hidden, online, requestPackage, readPackage } = await queueExport();
    hidden.mockReturnValue(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS * 10); });
    expect(readPackage).toHaveBeenCalledTimes(1);
    online.mockReturnValue(false);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(readPackage).toHaveBeenCalledTimes(1);
    online.mockReturnValue(true);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(readPackage).toHaveBeenCalledTimes(2);
    expect(readPackage).toHaveBeenLastCalledWith("a1", "p1");
    readPackage.mockResolvedValue({ kind: "paket", pkg: { id: "p1", state: "failed" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
    expect(readPackage).toHaveBeenCalledTimes(3);
    expect(requestPackage).toHaveBeenCalledTimes(1);
  });

  it("discards a deferred export read when leaving the page", async () => {
    const { hidden, readPackage } = await queueExport();
    hidden.mockReturnValue(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
    act(() => root?.unmount());
    root = undefined;
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
    expect(readPackage).toHaveBeenCalledTimes(1);
  });

  it("mounts the export overview only when the port can read it (NTE-MER-1)", async () => {
    expect((await mount({})).querySelector('[data-testid="merlin-sync"]')).toBeNull();
    document.body.innerHTML = "";
    const readSync = vi.fn<NonNullable<MerlinPort["readSync"]>>().mockResolvedValue({ kind: "ready", items: [] });
    const host = await mount({ port: { ...port, readSync } });
    expect(host.querySelector('[data-testid="merlin-sync"]')).not.toBeNull();
    expect(readSync).toHaveBeenCalledWith("a1");
  });

  it("focuses the select on a page opened by a choice, and only there", async () => {
    let host = await mount({});
    expect(document.activeElement).toBe(document.body);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    host = await mount({ focusChooser: true });
    const select = host.querySelector("select");
    expect(select).not.toBeNull();
    expect(document.activeElement).toBe(select);
    // A later mount without the wish does not take the focus (no state left behind by the earlier one).
    act(() => root?.unmount());
    document.body.innerHTML = "";
    await mount({});
    expect(document.activeElement).toBe(document.body);
  });

  it("names the kind of work in the options and hands the choice on", async () => {
    const chosen: string[] = [];
    const host = await mount({ onChoose: (id) => chosen.push(id) });
    const select = host.querySelector("select")!;
    expect([...select.options].map((o) => o.textContent)).toEqual([
      "Ogledni esej, Esej, rok je prošao", "Ogledni završni, Završni rad",
    ]);
    await act(async () => { select.value = "a2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(chosen).toEqual(["a2"]);
  });

  it("says that the file holds students' names", async () => {
    const host = await mount({});
    expect(host.querySelector('[data-testid="merlin-personal-data"]')?.textContent).toBe(t.personalData);
    expect(host.textContent).toContain(t.rosterNote);
    expect(t.personalData).toBe("Datoteka sadrži imena studenata; čuvajte je prema pravilima fakulteta.");
  });

  it("while the names are hidden says „Predano” without a time and that the file holds no names (ARH-S8c)", async () => {
    const hidden: MerlinRow = { ...SENT, familyName: null, givenName: null, submittedMinute: null, afterDeadline: null };
    const host = await mount({ data: { ...DATA, rows: [hidden] } });
    expect(host.querySelector('[data-testid="merlin-personal-data"]')?.textContent).toBe(t.noPersonalData);
    // The rows are then ordered by label, so the page must not say „po prezimenu”.
    expect(host.textContent).toContain(t.rosterNoteNoNames);
    expect(host.textContent).not.toContain("po prezimenu");
    expect(host.textContent).toContain(t.submittedNoTime);
    expect(host.textContent).not.toMatch(/Predano nema|nakon roka/);
  });

  it("offers no package and no list while nothing is submitted, and says why", async () => {
    const waiting: MerlinRow = { ...SENT, submitted: false, submittedMinute: null, afterDeadline: null,
      pdfName: null, pdfSha256: null, docxName: null, docxSha256: null };
    const host = await mount({ data: { ...DATA, rows: [waiting] } });
    expect(host.textContent).toContain(t.emptyTitle);
    expect(host.textContent).toContain(t.emptyBody);
    const buttons = (root: Element) => [...root.querySelectorAll("button")].map((button) => button.textContent);
    expect(buttons(host)).toEqual([]);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    expect(buttons(await mount({}))).toEqual(expect.arrayContaining([t.prepare, t.csv]));
  });

  it("keeps the students in the server's order", async () => {
    const later: MerlinRow = { ...SENT, familyName: "Žarić", givenName: "Iva" };
    const host = await mount({ data: { ...DATA, rows: [later, SENT] } });
    const text = host.textContent!;
    expect(text.indexOf("Žarić")).toBeGreaterThan(-1);
    expect(text.indexOf("Žarić")).toBeLessThan(text.indexOf("Oglednić"));
  });

  it("shows the whole fingerprint of a ready package", async () => {
    const sha256 = "0123456789abcdef".repeat(4);
    const host = await mount({ port: { ...port,
      requestPackage: async () => ({ kind: "zatrazeno", id: "p1", state: "ready" }),
      readPackage: async () => ({ kind: "paket", pkg: { id: "p1", state: "ready", downloadPath: "/paket", expiresAt: "2026-11-25T10:00:00Z", sha256 } }),
    } });
    await act(async () => { [...host.querySelectorAll("button")].find((button) => button.textContent === t.prepare)!.click(); });
    const status = host.querySelector('[data-testid="merlin-status"]')!;
    expect(status.textContent).toContain(t.packageFingerprint);
    expect(status.textContent!.replace(/\s/g, "")).toContain(sha256);
  });
});
