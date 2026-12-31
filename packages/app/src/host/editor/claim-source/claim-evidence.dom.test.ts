// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ClaimEvidence } from "./ClaimEvidence";
import { evidenceRows, pageKey, readDismissed } from "./evidence";
import { claimEvidenceHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({ list: vi.fn(), image: vi.fn() }));
vi.mock("@/client/source-proofs", async (load) => ({ ...await load<object>(), listProofs: api.list, readProofImage: api.image }));

vi.mock("../pdf-reader/PdfReaderHost", () => ({
  AttachedPdfReader: (props: { file: File; source: { id: string }; start: number }) =>
    createElement("p", { "data-reader": "" }, `${props.file.name}:${props.source.id}:${props.start}`),
}));

const place = (index: number, sourceId: string, page: string | null) => ({ index, sourceId, page, chapter: "1", sentence: `Ogledna tvrdnja ${index}.` });
const proof = (id: string, page: string) => ({ id, page, note: "", imagePath: "/x", sourceId: "s" });
const places = [place(0, "s", "str. 4–5"), place(1, "s", "9"), place(2, "s", null), place(3, "u", "2")];

let dispose = () => {};
beforeEach(() => {
  localStorage.clear();
  api.list.mockReset().mockImplementation(async (_: string, id: string) =>
    id === "s" ? { kind: "ok", proofs: [proof("p1", "4-5")] } : { kind: "nepoznato" });
  api.image.mockReset().mockResolvedValue({ kind: "ok", image: new Blob(["x"]) });
  vi.stubGlobal("createImageBitmap", async () => ({ width: 7, height: 3, close: () => {} }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => {} } as never);
});
afterEach(() => { dispose(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("matches a proof to the cited page and says nothing about proofs it could not read", () => {
  expect(pageKey("str. 4–5")).toBe(pageKey("4-5"));
  const rows = evidenceRows([...places, place(1, "s", "9")], new Map([["s", [proof("p1", "4-5")]], ["u", null]]));
  expect(rows.map((r) => r.state)).toEqual(["proof", "noProof", "noPage", "unknown", "noProof"]);
  expect(new Set(rows.map((r) => r.key)).size).toBe(5);
});

it("shows the proof of the page, offers other pages by hand and lets a check be set aside and restored", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => { act(() => root.unmount()); host.remove(); };
  const jumped: number[] = [];
  await act(async () => root.render(createElement(ClaimEvidence, { documentId: "d", assignmentId: "a", sources: [], places, onJump: (p) => void jumped.push(p.index) })));
  const buttons = (label: string) => [...host.querySelectorAll("button")].filter((b) => b.textContent === label);
  const click = async (label: string, n = 0) => act(async () => buttons(label)[n]!.click());
  expect(api.list).not.toHaveBeenCalled();
  await click(t.run);
  expect(api.list).toHaveBeenCalledTimes(2);
  for (const text of [t.proof("str. 4–5"), t.noProof("9"), t.noPage, t.unknown, t.others]) expect(host.textContent).toContain(text);
  await click(t.show("4-5"));
  const picture = host.querySelector("canvas");
  expect([picture?.getAttribute("aria-label"), picture?.width, picture?.height]).toEqual([t.image("4-5"), 7, 3]);
  // The policy of the page (img-src 'self') blocks a blob: address.
  expect(host.querySelector("img")).toBeNull();
  await click(t.jump, 1);
  expect(jumped).toEqual([1]);
  await click(t.dismiss);
  expect(host.textContent).not.toContain(t.noProof("9"));
  expect(readDismissed("d").size).toBe(1);
  await click(t.restore(1));
  expect(host.textContent).toContain(t.noProof("9"));
  expect(readDismissed("d").size).toBe(0);
});

it("opens the picked PDF on the cited page and keeps the file for the source's other citations", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => { act(() => root.unmount()); host.remove(); };
  await act(async () => root.render(createElement(ClaimEvidence, { documentId: "d", assignmentId: "a", sources: [], places, onJump: () => {} })));
  const click = async (label: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
  await click(t.run);
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File(["x"], "rad.pdf", { type: "application/pdf" })] });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
  const reader = () => host.querySelector("[data-reader]")?.textContent;
  expect(reader()).toBe("rad.pdf:s:4");
  await click(t.openPdf(9));
  expect(reader()).toBe("rad.pdf:s:9");
  await click(t.closePdf);
  expect(reader()).toBeUndefined();
});
