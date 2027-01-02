// @vitest-environment jsdom
import { createHash, webcrypto } from "node:crypto";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { forwardToServer } from "@/client/api";
import { downloadSavedDocx } from "@/components/editor/print-export/docx-download/DocxDownload";
import PdfExport from "./PdfExport";
import { pdfExportText as t } from "./messages.hr";

const context = vi.hoisted(() => ({ role: "student", documentId: "rad" }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "", role: context.role, accounts: ["student", "teacher"], page: { roles: [context.role] } }) }));
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalDocumentId: () => context.documentId, useLocalSignedOutIfAny: () => false,
}));
const download = vi.hoisted(() => vi.fn());
vi.mock("@/components/editor/EarlierDraft", () => ({ downloadBlob: download }));

const title = "Čitanje / i pisanje";
const version = { documentId: "rad", versionId: "8", savedAt: null, title };
const stem = "Ana-Anić_2027_esej_Odobrena-tema-Čitanje";
const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const headers = { "X-Export-Filename": encodeURIComponent(stem + ".pdf") };
const pdf = Buffer.from("%PDF-1.6");
const answer = { filename: "rad.pdf", reportHash: null, noticeKey: "workExport.plainPdf",
  pdfBase64: pdf.toString("base64"), outputSha256: createHash("sha256").update(pdf).digest("hex"),
  docxBase64: "UEsDBAE=", format: "pdf",
};

afterEach(() => { download.mockClear(); vi.unstubAllGlobals(); });

it("uses the verified response header only on the owner screen, never after cancellation", async () => {
  const request = vi.fn(async () => new Response("Ogledni sadržaj", { headers: {
    "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "x-export-snapshot-sha256": "a".repeat(64),
    "content-disposition": `attachment; filename="Ana-Anic_2027_esej_Odobrena-tema-Citanje.docx"; filename*=UTF-8''${encodeURIComponent(stem)}.docx`,
  } }));
  vi.stubGlobal("fetch", request);
  const c = new AbortController();
  const owned = { ...version, owner: true };
  const doc = await downloadSavedDocx(owned, c.signal);
  expect(doc).toMatchObject({ ok: true, snapshotSha256: "a".repeat(64) });
  expect(download.mock.calls[0]?.[1]).toBe(stem + ".docx");
  expect(await download.mock.calls[0]![0].text()).toBe("Ogledni sadržaj");
  expect(await downloadSavedDocx(version, c.signal)).toMatchObject({ ok: true, fileName: "rad.docx" });
  expect(download.mock.calls[1]?.[1]).toBe("rad.docx");
  const pending = downloadSavedDocx(owned, c.signal);
  c.abort();
  await pending;
  expect(download).toHaveBeenCalledTimes(2);
});

it.each(["owner", "legacy", "other", "mismatch", "portfolio", "plain", "uncited"] as const)("names the PDF and Word companion together for %s", async mode => {
  context.role = mode === "other" ? "teacher" : "student";
  context.documentId = mode === "mismatch" ? "drugi" : mode === "portfolio" ? "" : version.documentId;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("crypto", webcrypto);
  const server = vi.fn(async (_input: unknown, _init?: RequestInit) => Response.json(answer, {
    headers: { "cache-control": "no-store", ...(mode === "legacy" ? {} : headers) },
  }));
  const request = vi.fn(async (input: unknown, init?: RequestInit) => {
    const target = new URL(String(input), location.origin);
    return forwardToServer(new Request(target.href), "https://server.example", server);
  });
  vi.stubGlobal("fetch", request);
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = async (label: string) => {
    const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent === label);
    if (!button) throw new Error(host.textContent ?? label);
    await act(async () => { button.click(); });
  };
  try {
    await act(async () => { root.render(createElement(PdfExport, {
      assignmentId, version: { ...version, plain: mode === "plain", ...(mode === "uncited" && { uncited: "all" }) }, here: "/",
    })); });
    await click(t.start);
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    await click(t.pairedWord);
    const expected = ["owner", "plain", "uncited"].includes(mode) ? stem : mode === "portfolio" ? "Čitanje _ i pisanje" : "rad";
    expect(download.mock.calls.map(([, name]) => name)).toEqual([expected + ".pdf", expected + ".docx"]);
    expect(request).toHaveBeenCalledTimes(1);
    const suffix = mode === "plain" ? "/choice?highlights=none" : mode === "uncited" ? "/with-uncited?uncited=all" : "";
    expect(request.mock.calls[0]![1]?.cache).toBe("no-store");
    expect(server).toHaveBeenCalledTimes(1);
    expect(String(server.mock.calls[0]![0])).toBe(`https://server.example/api/v1/assignments/${assignmentId}/works/rad/export/pdf${suffix}`);
    expect(server.mock.calls[0]![1]?.cache).toBe("no-store");
    expect((await request.mock.results[0]!.value).headers.get("cache-control")).toBe("no-store");
  } finally { await act(async () => { root.unmount(); }); }
});

it("discards the previous owner's late export when the document changes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("crypto", webcrypto);
  let release!: (response: Response) => void;
  const late = new Promise<Response>(resolve => { release = resolve; });
  const request = vi.fn(() => late);
  vi.stubGlobal("fetch", request);
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (documentId: string) => act(async () => {
    context.role = "student";
    context.documentId = documentId;
    root.render(createElement(PdfExport, { assignmentId, version: { ...version, documentId }, here: "/" }));
  });
  try {
    await show("prvi");
    await act(async () => { Array.from(host.querySelectorAll("button")).find(b => b.textContent === t.start)!.click(); });
    expect(request).toHaveBeenCalledTimes(1);
    await show("drugi");
    await act(async () => { release(Response.json(answer, { headers })); });
    expect(download).not.toHaveBeenCalled();
  } finally { await act(async () => { root.unmount(); }); }
});
