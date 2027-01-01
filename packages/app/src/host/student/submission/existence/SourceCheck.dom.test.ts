// @vitest-environment jsdom
// E12: the sources are read from the text the server holds, only once the student opens the check, and nothing is asked
// of the catalogues before the button. Invented sources only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { existenceHr } from "../../../editor/bibliography/existence/messages.hr";
import { sourceCheckText as t } from "./messages.hr";
import type { SourcesRead } from "./read-sources";
import SourceCheck from "./SourceCheck";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
const SOURCE = "33333333-3333-4333-8333-333333333333";

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

const show = (read: (id: string) => Promise<SourcesRead>) => act(async () => root.render(h(SourceCheck, { assignmentId: ASSIGNMENT, read })));
const open = () => act(async () => {
  const details = host.querySelector("details")!;
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
});
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);

describe("the check of the sources before the submission", () => {
  it("reads nothing until it is opened, then offers the check on its button", async () => {
    const read = vi.fn(async (): Promise<SourcesRead> => ({ kind: "ready", sources: [{ id: SOURCE, label: "Ogledni (2020)", type: "book", title: "Ogledna knjiga", raw: {} }], places: [] }));
    await show(read);
    expect(read).not.toHaveBeenCalled();
    expect(host.textContent).toContain(t.small);
    await open();
    expect(read).toHaveBeenCalledExactlyOnceWith(ASSIGNMENT);
    expect(host.textContent).toContain(existenceHr.sends);
    expect(button(existenceHr.run)).toBeDefined();
  });

  it("says that the work has no sources, and offers another read after a failed one", async () => {
    const read = vi.fn<(id: string) => Promise<SourcesRead>>().mockRejectedValueOnce(new Error("mreža")).mockResolvedValueOnce({ kind: "ready", sources: [], places: [] });
    await show(read);
    await open();
    expect(host.textContent).toContain(t.unavailable);
    await act(async () => button(t.retry)!.click());
    expect(host.textContent).toContain(t.none);
    expect(button(existenceHr.run)).toBeUndefined();
  });
});
