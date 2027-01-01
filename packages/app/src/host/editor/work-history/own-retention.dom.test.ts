// @vitest-environment jsdom
// R-65: the rule of keeping the work stands on the same window as its versions, and is asked only when opened.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { readWorkRetention } from "../../../../../../src/client/work-retention";
import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import { submitText } from "../../student/submission/submit/messages.hr";
import { OwnWorkHistory } from "./OwnWorkHistory";

// The window needs no open editor for this; the restore's editor does.
// One object for every render, as the hook gives; a new one each time would restart the restore without end.
const editor = vi.hoisted(() => ({}));
vi.mock("../../student/document-history/restore/restore-editor", () => ({ useRestoreEditor: () => editor }));
vi.mock("../../../../../../src/client/work-retention", () => ({ readWorkRetention: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

it("shows the retention rule under the versions once it is opened", async () => {
  vi.stubGlobal("fetch", async () => Response.json({}, { status: 503 }));
  const rule = vi.mocked(readWorkRetention).mockResolvedValue({ state: "not_set" });
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(createElement(OwnWorkHistory, { open: true, onClose: () => undefined, onCompare: () => undefined, documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort() })));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const fold = [...el.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === submitText.retention.title)!;
  expect(rule).not.toHaveBeenCalled();
  await act(async () => { fold.open = true; fold.dispatchEvent(new Event("toggle")); });
  expect(rule).toHaveBeenCalledWith("dok-1");
  expect(fold.textContent).toContain(submitText.retention.notSet);
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
