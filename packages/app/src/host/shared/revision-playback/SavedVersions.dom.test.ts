// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SavedVersions } from "./SavedVersions";
import { versionText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../teacher/slides/read", () => ({ readSlidesRevisions: read }));
vi.mock("../../teacher/work/sheet/read", () => ({ readSheetReview: read }));
vi.mock("../../teacher/slides/SlidesReview", () => ({ SlidesReview: ({embedded}: {embedded: boolean}) => embedded ? "SLIDES" : "EXPORT" }));
vi.mock("../../teacher/work/sheet/SheetReview", () => ({ SheetVersions: () => "GRID" }));

for (const kind of ["slides", "spreadsheet"] as const) {
  it(kind + " reads only while expanded, hides unavailable versions and retries", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    read.mockReset().mockResolvedValueOnce({ kind: "notFound" }).mockResolvedValueOnce(
      kind === "slides" ? { kind, revisions: [{revision: 2}], more: false } : {kind: "sheet", revision: 2});
    try {
      await act(async () => root.render(h(SavedVersions, { kind, documentId: "work", path: "/student" })));
      expect(read).not.toHaveBeenCalled();
      const toggle = async () => {
        await act(async () => {
          const details = host.querySelector("details")!;
          details.open = !details.open;
          details.dispatchEvent(new Event("toggle"));
        });
      };
      await toggle();
      expect(host.textContent).toContain(t.unavailable);
      await act(async () => { host.querySelector("button")!.click(); });
      expect(read).toHaveBeenLastCalledWith("work");
      expect(host.textContent).toContain(kind === "slides" ? "SLIDES" : "GRID");
      await toggle();
      expect(host.textContent).toBe(t.saved);
    } finally { act(() => root.unmount()); }
  });
}
