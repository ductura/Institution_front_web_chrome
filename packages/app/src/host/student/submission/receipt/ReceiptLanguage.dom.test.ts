// @vitest-environment jsdom
// IDN-16: a language changed on the confirmation keeps what the student opened and what the page received,
// with the old words until the English ones arrive. A file of its own, so they are not loaded yet. Invented data only.
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import { useLocale } from "../../../../i18n";
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import { stubCall } from "../../../shared/api-call-stub";
import type { RevisionCall } from "../revision/contract";
import RevisionNotice from "../revision/RevisionNotice";
import { revisionText } from "../revision/messages.hr";
import { receiptText } from "./messages.hr";
import ReceiptScreen from "./ReceiptScreen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const RECEIPT = {
  kind: "potvrdeno",
  receipt: { payload: {
    submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13", assignmentId: ASSIGNMENT, requestedAt: "2026-11-12T20:15:00.123456Z",
    dueAt: "2026-11-12T22:00:00.000000Z", signedAt: "2026-11-12T20:16:00.000000Z", afterDeadline: false,
    documentId: "izmisljeni-dokument-1", evidenceRecord: "continuous", artifactSha256: "0123456789abcdef".repeat(4), revision: 3, assignmentVersion: 1,
  } },
} as unknown as Extract<ReceiptRead, { kind: "potvrdeno" }>;
const REQUEST = {
  id: "00000000-0000-4000-8000-000000001711", targetId: ASSIGNMENT, documentId: "izmisljeni-rad-1",
  comment: "Invented comment.", revisionDueAt: "2026-12-15T12:00:00.000Z", createdAt: "2026-11-21T09:00:00.000Z", readAt: null,
};
const revisionCall = () => stubCall<RevisionCall>(async () => ({ ok: true, status: 200, body: { notifications: [REQUEST], nextBefore: null } }));
const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;
const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });

function ToEnglish() {
  const { setLocale } = useLocale();
  return createElement("button", { type: "button", onClick: () => void setLocale("en") }, "to-en");
}

describe("a language change on the confirmation", () => {
  it("keeps the opened summary and the sent revision, now in English", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const click = async (name: string) => {
      const button = [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
      await act(async () => { button.click(); });
      await flush();
    };
    act(() => root.render(createElement(LocaleProvider, { call, children: createElement(Fragment, null,
      createElement(ToEnglish),
      createElement(RevisionNotice, { assignmentId: ASSIGNMENT, call: revisionCall, send: async () => 200 }),
      createElement(ReceiptScreen, {
        read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", given: ["Invented line"],
        summary: createElement("p", { id: "sb-sum-h" }, "summary-body"),
      }),
    ) })));
    await flush();
    await click("Pošalji doradu");
    await click("Otvori sažetak procesa");

    let lost = false;
    const watcher = new MutationObserver(() => { lost ||= !host.textContent!.includes("summary-body"); });
    watcher.observe(host, { childList: true, subtree: true });
    await click("to-en");
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();
    watcher.disconnect();

    expect(lost).toBe(false);
    const text = host.textContent!;
    expect(text).toContain("The revision was sent to your teacher.");
    expect(text).toContain("Revision due 15 December 2026");
    expect(text).toContain("Time of submission");
    expect(text).toContain("12 November 2026");
    expect(text).toContain("Close process summary");
    expect(text).toContain("Keep your receipt");
    // The step bar and the log check are not part of this slice, so the tables themselves are compared.
    const left = [...Object.values(receiptText), ...Object.values(revisionText)].filter((v) => v.length > 8 && !v.includes("{") && text.includes(v));
    expect(left).toEqual([]);
    expect(text).not.toMatch(/\bu \d{2}:\d{2}/);
    act(() => root.unmount());
    host.remove();
  });
});
