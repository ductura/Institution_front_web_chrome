// @vitest-environment jsdom
import { act, createElement as h, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { newNodeId, paragraphNode, textNode } from "@/domain/document";
import MentorExport from "./MentorExport";

const api = vi.hoisted(() => ({ readGrade: vi.fn(), downloadSavedDocx: vi.fn(), downloadBlob: vi.fn() }));
vi.mock("../work/review/read", () => api);
vi.mock("@/components/editor/print-export/docx-download/DocxDownload", () => api);
vi.mock("@/components/editor/EarlierDraft", () => api);

const props: ComponentProps<typeof MentorExport> = {
  documentId: "rad", edition: 7,
  facts: { assignmentId: "z", previousId: null, nextId: null, studentName: "Privatno ime", state: "predano",
    receipt: { submittedAt: "2026-02-11T00:00:00Z", dueAt: "2026-02-11T00:00:00Z", version: 7, record: "continuous", afterDeadline: false } },
  reviewDocument: { schemaVersion: 1, nodes: [paragraphNode(newNodeId(), [textNode("Rad <img>")]), paragraphNode(newNodeId(), [textNode("Kraj")])] },
};
let root: Root;
const show = (next = props) => act(async () => { root.render(h(MentorExport, next)); });
const click = (name: string) => act(async () => {
  const button = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.startsWith(name));
  expect(button).toBeTruthy();
  button!.click();
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.readGrade.mockResolvedValue("eligible");
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("blocks practice, unresolved access and mismatched receipts", async () => {
  await show({ ...props, edition: 8 });
  expect(api.readGrade).not.toHaveBeenCalled();
  expect(document.querySelector("button")).toBeNull();
  api.readGrade.mockResolvedValueOnce("unknown").mockResolvedValueOnce("practice");
  await show();
  expect(document.querySelectorAll("button")).toHaveLength(1);
  await click("Pokušaj ponovno");
  expect(document.querySelector("button")).toBeNull();
  expect(document.body.textContent).toContain("Probni zadatak");
});

it("pins DOCX to the reviewed revision and cancels it on navigation", async () => {
  api.downloadSavedDocx.mockReturnValue(new Promise(() => {}));
  await show();
  await click("Word dokument");
  const [version, signal] = api.downloadSavedDocx.mock.calls[0]!;
  expect(version).toMatchObject({ versionId: "7", documentId: "rad", title: "rad-V7" });
  expect(signal.aborted).toBe(false);
  await show({ ...props, documentId: "drugi" });
  expect(signal.aborted).toBe(true);
});

it("only prints and copies manuscript text, even with other panels visible", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  document.body.append("Privatna bilješka");
  await show();
  await click("Kopiraj tekst");
  expect(writeText).toHaveBeenCalledWith("Rad <img>\n\nKraj");
  await click("Običan tekst");
  expect(api.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), "rad-V7.txt");
  const frame = document.querySelector("iframe")!.contentWindow!;
  frame.print = vi.fn();
  await click("Ispis i PDF");
  expect(frame.print).toHaveBeenCalledOnce();
  expect(frame.document.body.textContent).toBe("Rad <img>\n\nKraj");
  expect(frame.document.querySelector("img")).toBeNull();
});

it("offers manual copy for a draft without requesting a latest Word version", async () => {
  vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) } });
  await show({ ...props, edition: "live", facts: { ...props.facts, state: "nije_predano", receipt: null } });
  expect(document.body.textContent).not.toContain("Word dokument");
  await click("Kopiraj tekst");
  const field = document.querySelector("textarea")!;
  expect(field.readOnly).toBe(true);
  expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe("Rad <img>\n\nKraj");
  await show();
  expect(document.querySelector("textarea")).toBeNull();
});

it("offers no file while the names are not shown", async () => {
  await show({ ...props, facts: { ...props.facts, studentName: null, receipt: null, withheld: { version: 7, record: "continuous" } } });
  expect(document.querySelector("[role=status]")!.textContent).toBe("Izvoz je dostupan kad se prikažu imena studenata.");
  expect(document.querySelectorAll("button")).toHaveLength(0);
});
