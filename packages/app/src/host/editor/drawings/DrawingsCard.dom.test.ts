// @vitest-environment jsdom
// WEB-PRILOG-CRTEZ-VERZIJE: the "Crteži" card over a fake port: list with versions, add a drawing (file + preview image),
// add a version with expectedVersion, a conflict that reloads, refusals, the original saved, and the read-only card.
import { createHash, webcrypto } from "node:crypto";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DrawingsCard } from "./DrawingsCard";
import { MentorDrawings } from "./DrawingsReview";
import { ASSIGNMENT, DRAWING, STUDENT, V2, drawing, version } from "./fixtures";
import { drawingsHr as t } from "./messages.hr";
import type { Drawing, Version } from "./model";
import type { BytesRead, DrawingsPort, ListRead, WriteResult } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
let root: Root | undefined;
// jsdom has no SubtleCrypto; the card checks every file and preview against its SHA-256.
beforeEach(() => { vi.stubGlobal("crypto", webcrypto); });
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ready = (...drawings: Drawing[]): ListRead => ({ kind: "ready", drawings });
const okFile: BytesRead = { kind: "ok", version: version(2), base64: "YSxi" };
const okPreview: BytesRead = { kind: "ok", version: version(2), base64: "eHl6" };

// A real one-pixel PNG: the size is read from its header before anything is decoded.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const withPng = (n: number): Version => version(n, { preview: { mediaType: "image/png", byteSize: PNG.length, sha256: createHash("sha256").update(PNG).digest("hex"), sameAsFile: false } });
const pictured = () => drawing({ versions: [withPng(1), withPng(2)] });
const pngRead = (over: Partial<Extract<BytesRead, { kind: "ok" }>> = {}): BytesRead => ({ kind: "ok", version: withPng(2), base64: PNG.toString("base64"), ...over });
/** jsdom decodes and draws nothing; the e2e test drawings-preview.spec.ts reads the real pixels. */
function stubCanvas() {
  const draws: unknown[] = [];
  const closed: unknown[] = [];
  vi.stubGlobal("createImageBitmap", async () => ({ width: 7, height: 3, close: () => { closed.push(1); } }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: (...args: unknown[]) => { draws.push(args); } } as never);
  return { draws, closed };
}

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
/** The card reads and hashes the bytes asynchronously, so a fixed number of ticks is not enough on a loaded machine. */
const said = (host: HTMLElement, text: string) => vi.waitFor(async () => { await settle(); expect(host.textContent).toContain(text); });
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
  if (el === null) throw new Error("no file field");
  Object.defineProperty(el, "files", { value: [file], configurable: true });
  await act(async () => { el!.dispatchEvent(new Event("change", { bubbles: true })); });
};
const files = (host: HTMLElement) => [...host.querySelectorAll<HTMLInputElement>("input[type=file]")];
/** A file of a given size without its bytes. */
const sized = (name: string, size: number) => Object.defineProperty(new File(["x"], name), "size", { value: size });
/** The main file and, for a DWG or DXF, the picture whose field appears after it. */
const pickBoth = async (host: HTMLElement, main: File, picture = new File(["xyz"], "tlocrt.png")) => { await pick(files(host)[0] ?? null, main); await pick(files(host)[1] ?? null, picture); };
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

  it("draws the preview image on a canvas only when its bytes match, and hides it again", async () => {
    const { draws, closed } = stubCanvas();
    const { port } = fakePort([ready(pictured())]);
    const asked: string[] = [];
    const host = await mount({ ...port, preview: async (id) => { asked.push(id); return pngRead(); } });
    expect(button(host, t.showPreview)?.getAttribute("aria-expanded")).toBe("false");
    await click(button(host, t.showPreview));
    const picture = host.querySelector("canvas")!;
    expect([picture.hidden, picture.getAttribute("role"), picture.getAttribute("aria-label")]).toEqual([false, "img", t.previewAlt("Tlocrt prizemlja", 2)]);
    expect([picture.width, picture.height, draws.length, closed.length, asked]).toEqual([7, 3, 1, 1, [V2]]);
    // The policy of the page (img-src 'self') blocks a data: or blob: address, and style-src 'self' an inline style.
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector("[data-work-drawing] [style]")).toBeNull();
    await click(button(host, t.hidePreview));
    expect(host.querySelector("canvas")).toBeNull();
    expect(button(host, t.hidePreview)).toBeUndefined();
  });

  it.each([
    ["other bytes of the same length", (): BytesRead => { const bytes = Buffer.from(PNG); bytes[bytes.length - 1]! ^= 1; return pngRead({ base64: bytes.toString("base64") }); }],
    ["bytes of another length", (): BytesRead => pngRead({ base64: PNG.subarray(0, -1).toString("base64") })],
    ["the preview of another version", (): BytesRead => pngRead({ version: { ...withPng(1) } })],
    ["no answer", (): BytesRead => ({ kind: "unavailable" })],
  ])("draws nothing for %s", async (_name, read) => {
    const { draws } = stubCanvas();
    const host = await mount({ ...fakePort([ready(pictured())]).port, preview: async () => read() });
    await click(button(host, t.showPreview));
    await said(host, t.previewNone);
    expect(draws).toHaveLength(0);
    expect(host.querySelector("canvas")?.hidden).toBe(true);
  });

  it("draws nothing when a matching file is not a picture", async () => {
    const { draws } = stubCanvas();
    const host = await mount(fakePort([ready(drawing())]).port);
    await click(button(host, t.showPreview));
    await said(host, t.previewNone);
    expect(draws).toHaveLength(0);
  });

  it.each(["image/svg+xml", "application/pdf"] as const)("offers only the original for a preview of type %s and never asks for its bytes", async (mediaType) => {
    const preview = vi.fn(async () => okPreview);
    const v = version(1, { preview: { ...version(1).preview, mediaType } });
    const host = await mount({ ...fakePort([ready(drawing({ versions: [v] }))]).port, preview });
    expect(button(host, t.showPreview)).toBeUndefined();
    expect(host.textContent).toContain(t.previewNone);
    expect(button(host, t.download)).toBeDefined();
    expect(preview).not.toHaveBeenCalled();
  });

  it("reads the open picture once, however often the page draws itself again with a new handler", async () => {
    stubCanvas();
    const { port } = fakePort([ready(pictured())]);
    const preview = vi.fn(async () => pngRead());
    const live = { ...port, preview };
    const host = await mount(live);
    await click(button(host, t.showPreview));
    await act(async () => { root?.render(h(DrawingsCard, { assignmentId: ASSIGNMENT, port: live, onSignedOut: () => {} })); });
    expect(host.querySelector("canvas")?.hidden).toBe(false);
    await settle();
    expect(preview).toHaveBeenCalledTimes(1);
  });

  it("closes the window with its own button", async () => {
    const host = await mount(fakePort([ready(drawing())]).port);
    expect(host.querySelector("dialog")).not.toBeNull();
    await click(host.querySelector<HTMLButtonElement>('dialog button[aria-label="Zatvori"]') ?? undefined);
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

  it.each(["removed", "pagehide", "signed out", "other session", "other assignment", "other student"])("discards a late original after %s", async change => {
    localStorage.setItem("ductus-session-current", JSON.stringify({ tag: "first", at: 1 }));
    try {
      let release!: () => void;
      const pending = new Promise<void>(resolve => { release = resolve; });
      const file = vi.fn(async () => { await pending; return okFile; });
      const port = { ...fakePort([ready(drawing())]).port, file };
      const save = vi.fn();
      const props = { assignmentId: ASSIGNMENT, onSignedOut: vi.fn(), port, save };
      const mentor = change === "other student";
      if (mentor) {
        root = createRoot(document.body.appendChild(document.createElement("div")));
        await act(async () => { root!.render(h(MentorDrawings, { ...props, studentId: STUDENT })); });
      } else {
        await mount(port, false, props.onSignedOut, save);
      }
      await click(button(document.body, t.download));
      expect(file).toHaveBeenCalledTimes(1);
      expect(save).not.toHaveBeenCalled();
      act(() => {
        if (change === "removed") root!.render(null);
        if (change === "pagehide") {
          window.dispatchEvent(new Event("pagehide"));
          window.dispatchEvent(new Event("pageshow"));
        }
        if (change === "other assignment") root!.render(h(DrawingsCard, { ...props, assignmentId: "other" }));
        if (mentor) root!.render(h(MentorDrawings, { ...props, studentId: "other" }));
        if (change === "signed out") {
          localStorage.setItem("ductus-session-ended", JSON.stringify(["first"]));
          window.dispatchEvent(new Event("storage"));
        }
        if (change === "other session") localStorage.setItem("ductus-session-current", JSON.stringify({ tag: "next", at: 2 }));
      });
      const digest = vi.spyOn(webcrypto.subtle, "digest");
      await act(async () => { release(); await file.mock.results[0]!.value; });
      expect(digest).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    } finally {
      localStorage.removeItem("ductus-session-current");
      localStorage.removeItem("ductus-session-ended");
    }
  });

  it("saves the original of a version", async () => {
    const saved: string[] = [];
    // Reading the bytes and checking the digest can outlast the click helper's render turns.
    let finish!: () => void;
    const written = new Promise<void>(resolve => { finish = resolve; });
    const host = await mount(fakePort([ready(drawing())]).port, false, () => {}, (_b, name) => {
      saved.push(name);
      finish();
    });
    await click(button(host, t.download));
    await act(async () => { await written; });
    expect(saved).toEqual(["izmisljeni-tlocrt.dwg"]);
  });

  it("adds a drawing: the file and the preview image as Base64 with the title", async () => {
    const { port, calls } = fakePort([ready(), ready(drawing())], [{ kind: "ok", drawing: drawing(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.add));
    await pickBoth(host, new File(["a,b"], "izmisljeni-tlocrt.dwg"));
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
    await pick(files(host)[0]!, new File(["x"], "skripta.exe"));
    await type(field(host, t.form.titleField), "Crtež");
    await submit(host);
    expect(host.textContent).toContain(t.errors.type);
    await pickBoth(host, new File(["a,b"], "a.dwg"), new File(["x"], "b.dwg"));
    await submit(host);
    expect(host.textContent).toContain(t.errors.previewType);
    await pick(files(host)[1]!, new File(["xyz"], "b.png"));
    await type(field(host, t.form.titleField), " ");
    await submit(host);
    expect(host.textContent).toContain(t.errors.title);
    expect(calls.add).toHaveLength(0);
  });

  it("adds a version on the newest version and requires a note", async () => {
    const { port, calls } = fakePort([ready(drawing()), ready(drawing())], [{ kind: "ok", drawing: drawing(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.addVersion));
    await pickBoth(host, new File(["a,b"], "izmisljeni-tlocrt.dwg"));
    await submit(host);
    expect(host.textContent).toContain(t.errors.summary);
    expect(calls.addVersion).toHaveLength(0);
    await type(field(host, t.form.summary), "Dodana kota");
    await submit(host);
    expect(calls.addVersion).toEqual([[DRAWING, 2, "Dodana kota", { fileName: "izmisljeni-tlocrt.dwg", contentBase64: "YSxi", previewBase64: "eHl6" }]]);
  });

  // work-drawings-v1, "Prijenos": a DWG or DXF without a picture is a 422, and so is a PDF, PNG or SVG with one.
  it.each(["a.dwg", "A.DXF"])("asks for the picture of %s and sends nothing without it, for a drawing and for a version", async (name) => {
    for (const open of [t.add, t.addVersion]) {
      const { port, calls } = fakePort([ready(drawing())], [{ kind: "ok", drawing: drawing(), created: true }]);
      const host = await mount(port);
      await click(button(host, open));
      expect(files(host)).toHaveLength(1);
      await pick(files(host)[0]!, new File(["a,b"], name));
      expect(field(host, t.form.preview)?.required).toBe(true);
      if (open === t.add) await type(field(host, t.form.titleField), "Tlocrt");
      await type(field(host, t.form.summary), "Dodana kota");
      await submit(host);
      expect(host.querySelector("form [role=alert]")?.textContent).toBe(t.errors.previewMissing);
      expect([calls.add, calls.addVersion]).toEqual([[], []]);
      act(() => root?.unmount());
      document.body.innerHTML = "";
    }
  });

  it.each(["a.pdf", "a.png", "a.svg"])("%s is its own picture: no field for one, and a picture chosen earlier is not sent", async (name) => {
    const { port, calls } = fakePort([ready()], [{ kind: "ok", drawing: drawing(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.add));
    await pickBoth(host, new File(["a,b"], "a.dwg"));
    await pick(files(host)[0]!, new File(["a,b"], name));
    expect(field(host, t.form.preview) ?? null).toBeNull();
    expect(files(host)).toHaveLength(1);
    await type(field(host, t.form.titleField), "Tlocrt");
    await submit(host);
    expect(calls.add).toEqual([[ASSIGNMENT, "Tlocrt", null, { fileName: name, contentBase64: "YSxi", previewBase64: null }]]);
  });

  it("forgets the picture when the file changes to one without it and back", async () => {
    const { port, calls } = fakePort([ready()]);
    const host = await mount(port);
    await click(button(host, t.add));
    await pickBoth(host, new File(["a,b"], "a.dwg"));
    await pick(files(host)[0]!, new File(["a,b"], "a.pdf"));
    await pick(files(host)[0]!, new File(["a,b"], "a.dwg"));
    await type(field(host, t.form.titleField), "Tlocrt");
    await submit(host);
    expect(host.textContent).toContain(t.errors.previewMissing);
    expect(calls.add).toHaveLength(0);
  });

  it.each([
    ["a picture over 8 MiB", sized("b.png", 8 * 1024 * 1024 + 1), t.errors.previewTooLarge],
    ["an SVG picture over 512 KiB", sized("b.svg", 512 * 1024 + 1), t.errors.previewSvgTooLarge],
    ["an empty picture", sized("b.png", 0), t.errors.previewEmpty],
  ])("refuses %s before anything is sent and says so", async (_name, picture, text) => {
    const { port, calls } = fakePort([ready()]);
    const host = await mount(port);
    await click(button(host, t.add));
    await pickBoth(host, new File(["a,b"], "a.dwg"), picture);
    await type(field(host, t.form.titleField), "Tlocrt");
    await submit(host);
    expect(host.querySelector("form [role=alert]")?.textContent).toBe(text);
    expect(calls.add).toHaveLength(0);
  });

  it("refuses an SVG drawing over 512 KiB before anything is sent", async () => {
    const { port, calls } = fakePort([ready()]);
    const host = await mount(port);
    await click(button(host, t.add));
    await pick(files(host)[0]!, sized("a.svg", 512 * 1024 + 1));
    await type(field(host, t.form.titleField), "Tlocrt");
    await submit(host);
    expect(host.querySelector("form [role=alert]")?.textContent).toBe(t.errors.svgTooLarge);
    expect(calls.add).toHaveLength(0);
  });

  it("a conflict reloads the list and says so; another refusal keeps the form", async () => {
    const { port, calls } = fakePort([ready(drawing()), ready(drawing())], [{ kind: "refused", reason: "conflict" }]);
    const host = await mount(port);
    await click(button(host, t.addVersion));
    await pickBoth(host, new File(["a,b"], "a.dwg"));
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
    await pickBoth(host2, new File(["a,b"], "a.dwg"));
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
