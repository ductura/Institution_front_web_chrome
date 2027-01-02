// @vitest-environment jsdom
// NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" downloads only bytes under the server's fingerprint and says the
// export is no submission and nije dokaz autorstva; the file check below it is the browser's own, on the picked file.
import { webcrypto } from "node:crypto";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { confirmedSession, giveUp, sendCode, stepUpDialog } from "../../auth/step-up.fixture";
import EvidenceExport from "./EvidenceExport";
import ExportFileCheck from "./ExportFileCheck";
import ReceiptLogCheck from "./ReceiptLogCheck";
import type { ExportCheck } from "./export-check";
import type { Transport } from "./export-download";
import { MAX_EXPORT_ZIP_BYTES } from "./export-zip";
import { exportFixture } from "./export.fixture";
import { sha256Hex } from "./log-crypto";
import { evidenceExportText as t, exportCheckText as c } from "./messages.hr";

const signIn = vi.fn();
vi.mock("../../../../../../src/client/api", async (actual) => ({ ...(await actual<object>()), goToSignIn: (...args: unknown[]) => signIn(...args) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The VM pool's jsdom has no Web Crypto of its own; the browser's is Node's here (the same API).
if (globalThis.crypto?.subtle === undefined) vi.stubGlobal("crypto", webcrypto);

// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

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

const startButton = (el: HTMLElement) => [...el.querySelectorAll("button")].find((b) => b.textContent?.includes(t.start) || b.textContent?.includes(t.retry))!;
const result = (el: HTMLElement) => el.querySelector<HTMLElement>("[data-testid=evidence-export-result]")!;
const checkResult = (el: HTMLElement) => el.querySelector<HTMLElement>("[data-testid=export-check-result]")!;

/** Lets the effects and the browser's crypto run until `done` holds (a slow CI runner needs more than a few ticks). */
async function until(done: () => boolean, timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  while (!done()) {
    if (Date.now() > end) throw new Error("timed out");
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  }
}

const downloadSettled = (el: HTMLElement) => !["idle", "loading"].includes(result(el).getAttribute("data-kind") ?? "idle");

async function zipTransport(sha?: string) {
  const { zip } = await exportFixture();
  const named = sha ?? await sha256Hex(zip);
  const transport: Transport = vi.fn(async () => new Response(zip.slice(), { status: 200, headers: { "content-type": "application/zip", "x-content-sha256": named } }));
  return { zip, transport, named };
}

async function pick(el: HTMLElement, bytes: Uint8Array) {
  const input = el.querySelector<HTMLInputElement>("input[type=file]")!;
  const file = new File([bytes as Uint8Array<ArrayBuffer>], "evidencija-rada.zip", { type: "application/zip" });
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  await until(() => (el.querySelector("[data-testid=export-check-result]")?.getAttribute("data-kind") ?? "") !== "");
}

describe("EvidenceExport", () => {
  it("says before anything is asked that the export is no submission and nije dokaz autorstva", () => {
    const transport = vi.fn() as unknown as Transport;
    const el = mount(createElement(EvidenceExport, { documentId: "rad-1", transport }));
    expect(el.textContent).toContain(t.eventNotes);
    expect(el.textContent).toContain(t.notSubmission);
    expect(el.textContent).toContain(t.notProof);
    expect(el.textContent).toContain("Potpisi potvrda odnose se na odsječke.");
    expect(el.textContent).toContain("Dopune i prigovori provjeravaju se prema popisu datoteka u izvozu.");
    expect(el.textContent).toContain("nije dokaz autorstva");
    const limits = el.querySelector("[data-record-limits]");
    expect(limits?.textContent).toContain("promjena jednog znaka");
    expect(limits?.textContent).toContain("je li tekst generirala umjetna inteligencija. Diktiranje samo po sebi to ne dokazuje");
    expect(transport).not.toHaveBeenCalled();
    // The same section stands on a submitted work's page: it claims no state of the submission (review thread on #2124).
    expect(t.notSubmission).not.toMatch(/nepredan|nije predan/u);
    // PRODUCT §5 rule 2: no share or summary figure anywhere on it.
    expect(el.textContent).not.toMatch(/%/);
  });

  it("downloads the ZIP under its name and shows the fingerprint the bytes have", async () => {
    const { zip, transport, named } = await zipTransport();
    const save = vi.fn();
    const el = mount(createElement(EvidenceExport, { documentId: "rad-1", transport, save }));
    await act(async () => { startButton(el).click(); });
    await until(() => downloadSettled(el));
    expect(save).toHaveBeenCalledTimes(1);
    const [blob, name] = save.mock.calls[0]! as [Blob, string];
    expect(name).toBe("evidencija-rada.zip");
    expect(blob.type).toBe("application/zip");
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(zip);
    expect(result(el).getAttribute("role")).toBe("status");
    expect(result(el).textContent).toContain(t.done);
    expect(result(el).textContent?.replace(/\s/g, "")).toContain(named);
  });

  it("downloads after a fresh code when the server asks for one, and says so when the person gives up (IDN-6)", async () => {
    const { zip, named } = await zipTransport();
    const asked = () => new Response(JSON.stringify({ code: "forbidden", reason: "second_factor_required" }), { status: 403, headers: { "content-type": "application/problem+json" } });
    const answers = [asked(), asked(), new Response(zip.slice(), { status: 200, headers: { "content-type": "application/zip", "x-content-sha256": named } })];
    const transport: Transport = vi.fn(async () => answers.shift()!);
    const save = vi.fn();
    const el = mount(createElement(EvidenceExport, { documentId: "rad-1", transport, save, secondFactor: confirmedSession }));
    await act(async () => { startButton(el).click(); });
    await until(() => stepUpDialog() !== undefined);
    await giveUp();
    expect(result(el).textContent).toContain(t.stepUpCancelled);
    expect(save).not.toHaveBeenCalled();

    // The server takes the code.
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    await act(async () => { startButton(el).click(); });
    await until(() => stepUpDialog() !== undefined);
    const code = stepUpDialog()!.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(code, "123456");
      code.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await sendCode();
    await until(() => downloadSettled(el));
    expect(transport).toHaveBeenCalledTimes(3);
    expect(save).toHaveBeenCalledTimes(1);
    expect(result(el).textContent).toContain(t.done);
  });

  it("neither saves nor shows the last work's export once another work is open", async () => {
    const { zip, named } = await zipTransport();
    let release: (() => void) | null = null;
    let signal: AbortSignal | undefined;
    const transport: Transport = vi.fn(async (_path: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      await new Promise<void>((r) => { release = r; });
      return new Response(zip.slice(), { status: 200, headers: { "content-type": "application/zip", "x-content-sha256": named } });
    }) as unknown as Transport;
    const save = vi.fn();
    const el = mount(createElement(EvidenceExport, { documentId: "rad-1", transport, save }));
    await act(async () => { startButton(el).click(); });
    await until(() => release !== null);
    act(() => root!.render(createElement(EvidenceExport, { documentId: "rad-2", transport, save })));
    expect(signal?.aborted).toBe(true);
    await act(async () => { release!(); await new Promise((r) => setTimeout(r, 50)); });
    expect(save).not.toHaveBeenCalled();
    expect(result(el).getAttribute("data-kind")).toBe("idle");
  });

  it("saves nothing when the bytes are not the ones the server named, and says so as an alert", async () => {
    const { transport } = await zipTransport("0".repeat(64));
    const save = vi.fn();
    const el = mount(createElement(EvidenceExport, { documentId: "rad-1", transport, save }));
    await act(async () => { startButton(el).click(); });
    await until(() => downloadSettled(el));
    expect(save).not.toHaveBeenCalled();
    expect(result(el).getAttribute("role")).toBe("alert");
    expect(result(el).textContent).toContain(t.mismatch);
    expect(startButton(el).textContent).toContain(t.retry);
  });

  it("goes to sign-in on 401 and says not-found for another's work", async () => {
    const save = vi.fn();
    const expired: Transport = async () => new Response(null, { status: 401 });
    const el = mount(createElement(EvidenceExport, { documentId: "rad-1", here: "/aplikacija/x", transport: expired, save }));
    await act(async () => { startButton(el).click(); });
    await until(() => signIn.mock.calls.length > 0);
    expect(signIn).toHaveBeenCalledWith("/aplikacija/x");
    act(() => root?.unmount());
    const foreign: Transport = async () => new Response(null, { status: 404 });
    const other = mount(createElement(EvidenceExport, { documentId: "rad-2", transport: foreign, save }));
    await act(async () => { startButton(other).click(); });
    await until(() => downloadSettled(other));
    expect(result(other).textContent).toContain(t.notFound);
    expect(save).not.toHaveBeenCalled();
  });
});

describe("ExportFileCheck", () => {
  it("checks the picked file in the browser and shows its fingerprint", async () => {
    const { zip } = await exportFixture();
    const el = mount(createElement(ExportFileCheck, {}));
    await pick(el, zip);
    expect(checkResult(el).getAttribute("data-kind")).toBe("verified");
    expect(checkResult(el).textContent).toContain(c.verified(2));
    expect(checkResult(el).textContent).toContain(c.scope);
    expect(checkResult(el).querySelector("[data-tone=ok]")).not.toBeNull();
    expect(checkResult(el).textContent?.replace(/\s/g, "")).toContain(await sha256Hex(zip));
  });

  it("reports a malformed dispute file without repeating its contents", async () => {
    const text = "Privatna rečenica iz prigovora.";
    const { zip } = await exportFixture({ disputes: { format: "ductura.event-disputes.v1", records: [{ text }] } });
    const el = mount(createElement(ExportFileCheck, {}));
    await pick(el, zip);
    expect(checkResult(el).getAttribute("role")).toBe("alert");
    expect(checkResult(el).textContent).toContain(c.disputes);
    expect(checkResult(el).textContent).toContain(c.problemNext);
    expect(el.textContent).not.toContain(text);
  });

  it("says a broken file as an alert with the next step", async () => {
    const { zip } = await exportFixture({ breakSignature: true });
    const el = mount(createElement(ExportFileCheck, {}));
    await pick(el, zip);
    expect(checkResult(el).getAttribute("role")).toBe("alert");
    expect(checkResult(el).textContent).toContain(c.receipt);
    expect(checkResult(el).textContent).toContain(c.problemNext);
  });

  it("says a file that is no export, and a check that cannot run", async () => {
    const el = mount(createElement(ExportFileCheck, {}));
    await pick(el, new TextEncoder().encode("nije izvoz"));
    expect(checkResult(el).textContent).toBe(c.notExport);
    act(() => root?.unmount());
    const failing = mount(createElement(ExportFileCheck, { check: async (): Promise<ExportCheck> => { throw new Error("x"); } }));
    await pick(failing, new Uint8Array([1]));
    expect(checkResult(failing).textContent).toBe(c.unreadable);
  });

  it("refuses a file larger than any export by its size, without reading it", async () => {
    const check = vi.fn(async (): Promise<ExportCheck> => ({ kind: "notExport" }));
    const el = mount(createElement(ExportFileCheck, { check }));
    const input = el.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File([new Uint8Array([1])], "evidencija-rada.zip", { type: "application/zip" });
    Object.defineProperty(file, "size", { value: MAX_EXPORT_ZIP_BYTES + 1 });
    const read = vi.spyOn(file, "arrayBuffer");
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await until(() => checkResult(el).getAttribute("data-kind") === "tooLarge");
    expect(checkResult(el).textContent).toBe(c.tooLarge);
    expect(read).not.toHaveBeenCalled();
    expect(check).not.toHaveBeenCalled();
  });

  it("is on the receipt page next to the receipt check (ReceiptLogCheck)", async () => {
    const exportCheck = vi.fn(async (): Promise<ExportCheck> => ({ kind: "notExport" }));
    const el = mount(createElement(ReceiptLogCheck, { receipt: {}, check: vi.fn(), exportCheck }));
    expect(el.textContent).toContain(c.title);
    await pick(el, new Uint8Array([1, 2]));
    expect(exportCheck).toHaveBeenCalledWith(new Uint8Array([1, 2]));
    expect(checkResult(el).textContent).toBe(c.notExport);
  });
});
