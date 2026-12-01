// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import type { DocumentHistoryPort } from "../../shared/document-history/model";
import { FAKE_IMPORTS } from "../../shared/document-history/fake-port";
import { announceImportConfirmed } from "../../shared/document-history/import-confirmed-event";
import { HistorySection } from "./HistorySection";

vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalEditor: () => null,
  useLocalSignedOut: () => false,
  useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; });

describe("import history is read again after a confirmed import", () => {
  it("reads once on mount and again when an import of this work is confirmed, not for another work", async () => {
    const read = vi.fn(async () => ({ kind: "ready" as const, imports: FAKE_IMPORTS }));
    const importsPort: DocumentHistoryPort = { read };
    host = document.createElement("div");
    document.body.append(host);
    await act(async () => { createRoot(host!).render(createElement(HistorySection, { documentId: "dok-1", port: fakeTimeMachinePort(), importsPort })); });
    expect(read).toHaveBeenCalledTimes(1);

    await act(async () => { announceImportConfirmed("dok-2"); });
    expect(read).toHaveBeenCalledTimes(1);

    await act(async () => { announceImportConfirmed("dok-1"); });
    expect(read).toHaveBeenCalledTimes(2);
  });
});
