// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { fakeDocumentHistoryPort } from "../../shared/document-history/fake-port";
import { restoreMessages as text } from "../../student/document-history/restore/messages.hr";
import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import { HistorySection } from "./HistorySection";

// Keep the real restore form, version list and Studio receipts mounted together.
// Only the editor's restore port is replaced. Its identity stays stable like the page's.
vi.mock("../../student/document-history/restore/restore-editor", () => {
  const editor = {};
  return { useRestoreEditor: () => editor };
});
vi.mock("../../student/document-history/restore/client-port", () => ({
  clientRestorePort: () => ({ restore: async () => ({ kind: "saved" }) }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps the confirmed restore label when the version list refreshes alongside Studio receipts", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const port = fakeTimeMachinePort();
  const versions = vi.spyOn(port, "versions");
  const importsPort = fakeDocumentHistoryPort();
  const render = (documentId: string) => act(async () => {
    root.render(createElement(HistorySection, { documentId, port, importsPort }));
  });
  const button = (label: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === label)!;
  try {
    await render("dok-1");
    const initialReads = versions.mock.calls.length;
    const select = host.querySelector<HTMLSelectElement>(`section[aria-label="${text.title}"] select`)!;
    await act(async () => {
      select.value = "1";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => { button(text.action).click(); });
    await act(async () => { button(text.confirm).click(); });
    expect(versions.mock.calls.length).toBeGreaterThan(initialReads);
    const confirmed = '[data-restored-from="1"][data-confirmed="true"]';
    expect(host.querySelector(confirmed)?.textContent).toBe(text.restoredVersion(1));
    await render("dok-2");
    expect(host.querySelector("[data-restored-from]")).toBeNull();
  } finally {
    await act(async () => { root.unmount(); });
    host.remove();
  }
});
