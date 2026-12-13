// @vitest-environment jsdom
// P3 "O predaji": the real receipt rows, the PDF read, the version list, the dialogs. Invented work and text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { formatDateTimeHr } from "@/lib/i18n/hr";
import type { ReceiptPdfRead } from "@/client/teacher-submissions";
import type { N11Port } from "../../../../n11/model";
import { OPredaji } from "./index";
import { oPredajiMessages as text } from "./messages.hr";
import { revisionHref, timeline, versionRows } from "./model";

const SHA = "fedcba9876543210".repeat(4);
vi.mock("@/client/api", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  createApi: () => async () => ({ ok: false, status: 404, code: "not_found" }), goToSignIn: () => {},
}));
vi.mock("@/client/confirmation-code", () => ({ readTeacherConfirmationCode: async () => ({ kind: "ok", code: "ABCD-1234" }) }));
vi.mock("@/client/teacher-work", () => ({
  readTeacherWorkReceipt: async () => ({
    kind: "ready", state: "predano", studentName: "Iva Primjer", assignmentId: "a", studentId: "s",
    submission: { kind: "potvrdeno", receipt: { payload: {
      receiptSchema: "ductus-submission-receipt-v2", submissionId: "00000000-0000-4000-8000-0000000000c7", evidenceDomainId: "d",
      principalId: "p", assignmentId: "a", assignmentVersion: 1, documentId: "doc", evidencePackageId: "e", revision: 2,
      artifactSha256: SHA, evidenceHeadSegmentHash: "h", evidenceRecord: "continuous", requestedAt: "2026-11-05T20:14:07.482Z",
      dueAt: "2026-11-05T22:59:59.000Z", afterDeadline: false, signedAt: "2026-11-05T20:14:09.106Z",
    }, payloadDigestSha256: "x", signature: { algorithm: "Ed25519", keyId: "k", keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: "s" } } },
  }),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const sub = (revision: number, savedMinute: string) => ({ kind: "submission" as const, revision, savedMinute });
const port: N11Port = {
  versions: async () => ({ kind: "ready", versions: [sub(1, "2026-11-04T18:00:00.000Z"), sub(2, "2026-11-05T20:14:00.000Z"), { kind: "checkpoint", revision: 3, savedMinute: "2026-11-05T21:00:00.000Z" }] }),
  compare: async () => ({ kind: "unavailable" }),
};

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.restoreAllMocks(); });

async function show(extra: Record<string, unknown> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(OPredaji, { documentId: "d1", workHref: "/rad", compareHref: "/rad/usporedba", replayHref: "/rad/reprodukcija", port, verifyHref: (p: string) => `/app${p}`, ...extra }));
  });
  for (let i = 0; i < 3; i++) await act(async () => {});
}
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label)) ?? null;

describe("model", () => {
  it("lists submitted versions newest first and the timeline oldest first", () => {
    const rows = versionRows([sub(1, "2026-11-04T18:00:00.000Z"), sub(2, "2026-11-05T20:14:00.000Z")]);
    expect(rows.map((r) => r.revision)).toEqual([2, 1]);
    expect(rows[0]!.latest).toBe(true);
    expect(timeline(rows).map((r) => r.revision)).toEqual([1, 2]);
    expect(revisionHref("/x", 1)).toBe("/x?v=1");
  });
});

describe("P3 O predaji", () => {
  it("shows the real receipt: code, fingerprint groups, verification link", async () => {
    await show();
    expect(host!.textContent).toContain("ABCD-1234");
    expect(host!.textContent).toContain("fedc ba98");
    expect(host!.querySelector('a[href^="/app/"]')).not.toBeNull();
    expect(host!.textContent).not.toContain("Ogledni");
    expect(host!.textContent).not.toContain("·");
  });

  it("lists submitted versions only, with Čitaj for the newest and Usporedi for the older", async () => {
    await show();
    expect(host!.textContent).toContain(text.versionAt(1, formatDateTimeHr("2026-11-04T18:00:00.000Z")));
    expect(host!.textContent).not.toContain("V3");
    expect(host!.querySelector('a[href="/rad/usporedba?v=1"]')).not.toBeNull();
  });

  it("keeps the replay as its own link", async () => {
    await show();
    expect(host!.querySelector('a[href="/rad/reprodukcija"]')).not.toBeNull();
  });

  it("saves the receipt PDF the server built", async () => {
    const PDF = new Blob(["%PDF-1.7"], { type: "application/pdf" });
    const loadPdf = vi.fn(async (_id: string): Promise<ReceiptPdfRead> => ({ kind: "ok", blob: PDF, filename: "potvrda.pdf" }));
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await show({ loadPdf });
    await act(async () => { button(text.download)!.click(); });
    expect(loadPdf).toHaveBeenCalledWith("d1");
    expect(host!.textContent).toContain(text.pdfSaved);
  });

  it("says so when the PDF cannot be built", async () => {
    await show({ loadPdf: async () => ({ kind: "failed" }) });
    await act(async () => { button(text.download)!.click(); });
    expect(host!.textContent).toContain(text.pdfFailed);
  });

  it("opens the downloads and the 'Predani rad' dialogs", async () => {
    await show();
    await act(async () => { button(text.downloadsOpen)!.click(); });
    expect(document.body.textContent).toContain(text.downloadsPrint);
    await act(async () => { button(text.close)!.click(); });
    await act(async () => { button(text.viewsOpen)!.click(); });
    expect(document.body.textContent).toContain(text.viewCompare);
  });
});
