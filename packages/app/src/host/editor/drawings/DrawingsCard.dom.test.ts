// @vitest-environment jsdom
// WEB-PRILOG-CRTEZ-VERZIJE: the "Crteži" card over a fake port: list with versions, add a drawing (file + preview image),
// add a version with expectedVersion, a conflict that reloads, refusals, the original saved, and the read-only card.
import { webcrypto } from "node:crypto";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DrawingsCard } from "./DrawingsCard";
import { MentorDrawings } from "./DrawingsReview";
import { ASSIGNMENT, DRAWING, STUDENT, drawing, version } from "./fixtures";
import { drawingsHr as t } from "./messages.hr";
import type { Drawing } from "./model";
import type { BytesRead, DrawingsPort, ListRead, WriteResult } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
let root: Root | undefined;
// jsdom has no SubtleCrypto; the card checks every file and preview against its SHA-256.
beforeEach(() => { vi.stubGlobal("crypto", webcrypto); });
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const ready = (...drawings: Drawing[]): ListRead => ({ kind: "ready", drawings });
const okFile: BytesRead = { kind: "ok", version: version(2), base64: "YSxi" };
const okPreview: BytesRead = { kind: "ok", version: version(2), base64: "eHl6" };

function fakePort(reads: ListRead[], writes: WriteResult[] = []) {
  const calls = { list: 0, add: [] as unknown[][], addVersion: [] as unknown[][] };
  const port: DrawingsPort = {
    list: async () => { calls.list += 1; return reads[Math.min(calls.list - 1, reads.length - 1)]!; },
    add: async (...args) => { calls.add.push(args); return writes.shift() ?? { kind: "refused", reason: "failed" }; },
    addVersion: async (...args) => { calls.addVersion.push(args); return writes.shift() ?? { kind: "refused", reason: "failed" }; },
    file: async () => okFile,
    preview: async () => okPreview,
  };
  return { port, calls };
}

const settle = async () => { for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function mount(port: DrawingsPort, readOnly = false, onSignedOut = () => {}, save?: (blob: Blob, name: string) => void) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(DrawingsCard, { assignmentId: ASSIGNMENT, readOnly, port, onSignedOut, save })); });
  await settle();
  const row = [...document.body.querySelectorAll("button")].find((b) => b.querySelector("b")?.textContent === t.title);
  if (row !== undefined && !row.disabled) { await act(async () => { row.click(); }); await settle(); }
  return document.body;
}
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(name));
const click = async (b: HTMLButtonElement | undefined) => { if (b === undefined) throw new Error("no button"); await act(async () => { b.click(); }); await settle(); };
const field = (host: HTMLElement, label: string) => {
  const l = [...host.querySelectorAll("label")].find((x) => x.textContent?.trim().startsWith(label));
  const id = l?.getAttribute("for");
  return (id ? host.querySelector(`#${CSS.escape(id)}`) : l?.querySelector("input,textarea")) as HTMLInputElement | null;
};
const type = async (el: HTMLInputElement | null, value: string) => {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value); el!.dispatchEvent(new Event("input", { bubbles: true })); });
};
const pick = async (el: HTMLInputElement | null, file: File) => {
  Object.defineProperty(el, "files", { value: [file], configurable: true });
  await act(async () => { el!.dispatchEvent(new Event("change", { bubbles: true })); });
};
const submit = async (host: HTMLElement) => { await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); await settle(); };

describe("Crteži card", () => {
  it("lists the drawings with the newest version and the history of versions", async () => {
    const host = await mount(fakePort([ready(drawing())]).port);
    expect(host.textContent).toContain("Tlocrt prizemlja");
    expect(host.textContent).toContain(t.versions(2));
    expect(host.textContent).toContain(t.versionLabel(2));
    expect(host.textContent).toContain("Dodana kota 120 mm");
    expect(host.textContent).toContain(t.noNote);
    expect(button(host, t.add)).toBeDefined();
    expect(button(host, t.addVersion)).toBeDefined();
  });

  it("draws the preview on a canvas, with no address the CSP would block, and hides it again", async () => {
    const drawImage = vi.fn();
    const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never);
    const bitmap = { width: 4, height: 3, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmap));
    // A real PNG header (4 by 3), so the size check before decoding passes.
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 3]);
    const digest = [...new Uint8Array(await webcrypto.subtle.digest("SHA-256", png))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const shown = { ...version(2), preview: { mediaType: "image/png" as const, byteSize: png.length, sha256: digest, sameAsFile: false } };
    const port = { ...fakePort([ready(drawing())]).port, preview: async (): Promise<BytesRead> => ({ kind: "ok", version: shown, base64: btoa(String.fromCharCode(...png)) }) };
    const host = await mount(port);
    await click(button(host, t.showPreview));
    const canvas = host.querySelector("canvas")!;
    expect([canvas.hidden, canvas.width, canvas.height]).toEqual([false, 4, 3]);
    expect(canvas.getAttribute("aria-label")).toBe(t.previewAlt("Tlocrt prizemlja", 2));
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
    expect(host.querySelector("img")).toBeNull();
    await click(button(host, t.hidePreview));
    expect(host.querySelector("canvas")).toBeNull();
    context.mockRestore();
  });

  it("opens the history in place (no frame) and closes the window by a visible button", async () => {
    const host = await mount(fakePort([ready(drawing())]).port);
    expect(host.querySelector("details")).toBeNull();
    const list = host.querySelector(`ul[aria-label="${t.history}: Tlocrt prizemlja"]`) as HTMLUListElement;
    expect(list.hidden).toBe(true);
    await click(button(host, t.history));
    expect(list.hidden).toBe(false);
    await click(host.querySelector<HTMLButtonElement>(`button[aria-label="${t.close}"]`) ?? undefined);
    expect(host.querySelector("dialog")).toBeNull();
  });

  it("shows unavailable with a retry, not an empty list", async () => {
    const { port, calls } = fakePort([{ kind: "unavailable" }, ready()]);
    const host = await mount(port);
    expect(host.textContent).toContain(t.unavailable);
    expect(host.textContent).not.toContain(t.empty);
    await click(button(host, t.retry));
    expect(calls.list).toBe(2);
    expect(host.textContent).toContain(t.empty);
  });

  it("hands a signed-out read to the sign-in", async () => {
    const signedOut = vi.fn();
    await mount(fakePort([{ kind: "signedOut" }]).port, false, signedOut);
    expect(signedOut).toHaveBeenCalled();
  });

  it("saves the original of a version", async () => {
    const saved: string[] = [];
    const host = await mount(fakePort([ready(drawing())]).port, false, () => {}, (_b, name) => saved.push(name));
    await click(button(host, t.download));
    expect(saved).toEqual(["izmisljeni-tlocrt.dwg"]);
  });

  it("adds a drawing: the file and the preview image as Base64 with the title", async () => {
    const { port, calls } = fakePort([ready(), ready(drawing())], [{ kind: "ok", drawing: drawing(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.add));
    const inputs = host.querySelectorAll<HTMLInputElement>("input[type=file]");
    await pick(inputs[0]!, new File(["a,b"], "izmisljeni-tlocrt.dwg"));
    await pick(inputs[1]!, new File(["xyz"], "tlocrt.png"));
    await type(field(host, t.form.titleField), "Tlocrt prizemlja");
    await submit(host);
    expect(calls.add).toEqual([[ASSIGNMENT, "Tlocrt prizemlja", null, { fileName: "izmisljeni-tlocrt.dwg", contentBase64: "YSxi", previewBase64: "eHl6" }]]);
    expect(calls.list).toBe(2);
    expect(host.textContent).toContain(t.saved);
  });

  it("refuses a wrong type, a missing title and a wrong preview before anything is sent", async () => {
    const { port, calls } = fakePort([ready()]);
    const host = await mount(port);
    await click(button(host, t.add));
    const inputs = host.querySelectorAll<HTMLInputElement>("input[type=file]");
    await pick(inputs[0]!, new File(["x"], "skripta.exe"));
    await type(field(host, t.form.titleField), "Crtež");
    await submit(host);
    expect(host.textContent).toContain(t.errors.type);
    await pick(inputs[0]!, new File(["a,b"], "a.dwg"));
    await pick(inputs[1]!, new File(["x"], "b.dwg"));
    await submit(host);
    expect(host.textContent).toContain(t.errors.previewType);
    await pick(inputs[1]!, new File(["xyz"], "b.png"));
    await type(field(host, t.form.titleField), " ");
    await submit(host);
    expect(host.textContent).toContain(t.errors.title);
    expect(calls.add).toHaveLength(0);
  });

  it("adds a version on the newest version and requires a note", async () => {
    const { port, calls } = fakePort([ready(drawing()), ready(drawing())], [{ kind: "ok", drawing: drawing(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.addVersion));
    await pick(host.querySelector<HTMLInputElement>("input[type=file]"), new File(["a,b"], "izmisljeni-tlocrt.dwg"));
    await submit(host);
    expect(host.textContent).toContain(t.errors.summary);
    expect(calls.addVersion).toHaveLength(0);
    await type(field(host, t.form.summary), "Dodana kota");
    await submit(host);
    expect(calls.addVersion).toEqual([[DRAWING, 2, "Dodana kota", { fileName: "izmisljeni-tlocrt.dwg", contentBase64: "YSxi", previewBase64: null }]]);
  });

  it("a conflict reloads the list and says so; another refusal keeps the form", async () => {
    const { port, calls } = fakePort([ready(drawing()), ready(drawing())], [{ kind: "refused", reason: "conflict" }]);
    const host = await mount(port);
    await click(button(host, t.addVersion));
    await pick(host.querySelector<HTMLInputElement>("input[type=file]"), new File(["a,b"], "a.dwg"));
    await type(field(host, t.form.summary), "Dodana kota");
    await submit(host);
    expect(calls.list).toBe(2);
    expect(host.textContent).toContain(t.errors.conflict);
    expect(host.querySelector("form")).toBeNull();
    const other = fakePort([ready(drawing())], [{ kind: "refused", reason: "tooLarge" }]);
    document.body.innerHTML = "";
    act(() => root?.unmount());
    const host2 = await mount(other.port);
    await click(button(host2, t.addVersion));
    await pick(host2.querySelector<HTMLInputElement>("input[type=file]"), new File(["a,b"], "a.dwg"));
    await type(field(host2, t.form.summary), "x");
    await submit(host2);
    expect(host2.textContent).toContain(t.errors.tooLargeServer);
    expect(host2.querySelector("form")).not.toBeNull();
  });

  it("is read-only once the work is submitted: no add, no new version", async () => {
    const host = await mount(fakePort([ready(drawing())]).port, true);
    expect(host.textContent).toContain(t.readOnly);
    expect(button(host, t.add)).toBeUndefined();
    expect(button(host, t.addVersion)).toBeUndefined();
    expect(host.textContent).toContain("Tlocrt prizemlja");
  });
});

describe("mentor's drawings", () => {
  it("shows the drawings read-only, and unavailable is not empty", async () => {
    const list = vi.fn(async () => ready(drawing()) as ListRead);
    const port = { list, file: async () => okFile, preview: async () => okPreview };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(MentorDrawings, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port })); });
    await settle();
    expect(list).toHaveBeenCalledWith(ASSIGNMENT, STUDENT);
    expect(host.textContent).toContain("Tlocrt prizemlja");
    expect(button(host, t.addVersion)).toBeUndefined();
    list.mockResolvedValue({ kind: "unavailable" });
    act(() => root?.unmount());
    root = createRoot(host);
    await act(async () => { root?.render(h(MentorDrawings, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port })); });
    await settle();
    expect(host.textContent).toContain(t.unavailable);
    expect(host.textContent).not.toContain(t.emptyReadOnly);
  });
});
