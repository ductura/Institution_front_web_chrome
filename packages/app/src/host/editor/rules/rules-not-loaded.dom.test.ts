// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { toolNotLoaded } from "../toolbar/lazy-tool";
import { RulesHost } from "./RulesHost";

vi.mock("./RulesView", () => { throw new Error("chunk did not arrive"); });

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

it("says that the rules did not load and leaves the page standing", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const read = async () => ({ kind: "unavailable" }) as const;
  await act(async () => {
    root.render(h("div", null, h("p", null, "Rad"), h(RulesHost, { assignmentId: "a-1", readFormat: read as never, readReal: async () => null, readTools: async () => ({ ok: false, reason: "unavailable" }) as const, readWork: read, saveWork: vi.fn() })));
  });
  await act(async () => { requestDialog("rules"); });
  await vi.waitFor(async () => {
    await act(async () => undefined);
    expect(document.body.textContent).toContain(toolNotLoaded);
  });
  expect(host.textContent).toContain("Rad");
  await act(async () => { root.unmount(); });
});
