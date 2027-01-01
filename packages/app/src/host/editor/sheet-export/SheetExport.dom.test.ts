// @vitest-environment jsdom
// WEB-V14-SHEET-EXPORT: the two buttons as a student drives them. The transport is a recorded one; the bytes are invented.
import { createHash } from "node:crypto";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const downloads: { name: string; type: string }[] = [];
vi.mock("../../../../../../src/components/editor/EarlierDraft", () => ({
  downloadBlob: (blob: Blob, name: string) => { downloads.push({ name, type: blob.type }); },
}));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/" }) }));
const signIn = vi.fn();
vi.mock("../../../../../../src/client/api", async (orig) => ({ ...(await orig<object>()), goToSignIn: (...a: unknown[]) => signIn(...a) }));

import SheetExport from "./SheetExport";
import { CSV_MIME, XLSX_MIME } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; downloads.length = 0; signIn.mockReset(); });

const source = "e".repeat(64);
const ok = (type: string, bytes: number[], delay = 0, headers: Record<string, string> = {}) => (async () => {
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  return new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": type, ...headers } });
}) as unknown as typeof fetch;
const status = (s: number) => (async () => new Response(null, { status: s })) as unknown as typeof fetch;
const mount = async (transport: typeof fetch, online = () => true) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(SheetExport, { documentId: "d1", title: "Proračun", here: "/student/radni-prostor/a1", transport, online,
    readVersion: async () => ({ kind: "verified" as const, documentId: "d1", revision: 2, snapshotSha256: source }) })); });
};
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
const click = async (text: string) => {
  // Commit loading before polling; an outer act would keep the DOM stale.
  await act(async () => { button(text).click(); });
  const deadline = Date.now() + 2_000;
  while (document.querySelector('[role="status"]')?.textContent?.startsWith("Pripremam") && signIn.mock.calls.length === 0) {
    expect(Date.now(), "the export must finish or navigate to sign-in").toBeLessThan(deadline);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
};

describe("SheetExport", () => {
  it.each([0, 100])("downloads the CSV under the title and says so after a %d ms response", async (delay) => {
    await mount(ok(CSV_MIME, [65, 59, 66], delay));
    await click("Izvezi CSV");
    expect(downloads).toEqual([{ name: "Proračun.csv", type: CSV_MIME }]);
    expect(document.querySelector('[role="status"]')?.textContent).toBe("CSV je preuzet.");
  });
  it("downloads the .xlsx", async () => {
    const bytes = [0x50, 0x4b, 3, 4];
    await mount(ok(XLSX_MIME, bytes, 0, { "x-export-sheet-sha256": source,
      "content-digest": `sha-256=:${createHash("sha256").update(new Uint8Array(bytes)).digest("base64")}:` }));
    await click("Izvezi .xlsx");
    expect(downloads).toEqual([{ name: "Proračun.xlsx", type: XLSX_MIME }]);
  });
  it("does not download an unverified workbook from a server without digests", async () => {
    await mount(ok(XLSX_MIME, [0x50, 0x4b, 3, 4]));
    await click("Izvezi .xlsx");
    expect(downloads).toEqual([]);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("verziji tablice na poslužitelju");
  });
  it("identifies a different saved revision even when the file digest checks out", async () => {
    const bytes = [0x50, 0x4b, 3, 4];
    await mount(ok(XLSX_MIME, bytes, 0, { "x-export-sheet-sha256": "a".repeat(64),
      "content-digest": `sha-256=:${createHash("sha256").update(new Uint8Array(bytes)).digest("base64")}:` }));
    await click("Izvezi .xlsx");
    expect(downloads).toEqual([]);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("verziji tablice na poslužitelju. Datoteka nije preuzeta.");
    expect(button("Pokušaj ponovno")).toBeTruthy();
  });
  it("shows an error and downloads nothing when the work is not found, and offers a retry", async () => {
    await mount(status(404));
    await click("Izvezi CSV");
    expect(downloads).toEqual([]);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Rad nije pronađen");
    expect(button("Pokušaj ponovno")).toBeTruthy();
  });
  it("shows the unavailable line for 503 and for a wrong file", async () => {
    await mount(status(503));
    await click("Izvezi .xlsx");
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("trenutačno nije dostupan");
    act(() => root?.unmount());
    await mount(ok(XLSX_MIME, [1, 2, 3]));
    await click("Izvezi .xlsx");
    expect(downloads).toEqual([]);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("nije vratio očekivanu datoteku");
  });
  it("sends a signed-out student to sign in, with no file and no error line", async () => {
    await mount(status(401));
    await click("Izvezi CSV");
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(downloads).toEqual([]);
  });
  it("makes no request while offline and says so", async () => {
    const transport = vi.fn();
    await mount(transport as unknown as typeof fetch, () => false);
    await click("Izvezi CSV");
    expect(transport).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Niste na mreži");
  });
  it("tells that the export holds the saved state and the first sheet", async () => {
    await mount(status(404));
    expect(document.body.textContent).toContain("prvi list");
    expect(document.body.textContent).toContain("spremljeno na poslužitelju");
  });
});
