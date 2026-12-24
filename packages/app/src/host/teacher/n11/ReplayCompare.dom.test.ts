// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { replayEntry } from "../../shared/replay-entry/entry";
import N11Compare from "./Compare";
import { fakeN11Port, FAKE_VERSIONS } from "./fake-port";

vi.mock("../n06/task-context", () => ({ useTaskCrumb: () => undefined }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("pins only the latest submission and restores only an available earlier submission", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const previous = location.href;
  const port = fakeN11Port({ kind: "ready", versions: [
    ...FAKE_VERSIONS, { kind: "submission", revision: 6, savedMinute: "2026-11-06T18:00Z" },
  ] });
  try {
    for (const [param, expected] of [["1", "1"], ["5", "2"], ["1&ranija=2", "2"]] as const) {
      history.replaceState(null, "", "/rad/usporedba?ranija=" + param);
      await act(async () => root.render(h(N11Compare, {
        key: param, documentId: "d", signInHref: "/rad", replayHref: "/rad/reprodukcija?iz=comparison", port,
      })));
      expect(host.querySelector<HTMLSelectElement>("#f-cmp")?.value).toBe(expected);
      const link = host.querySelector<HTMLAnchorElement>("a[href*='predano=']")!;
      expect(link.search).toBe("?iz=comparison&predano=6&ranija=" + expected);
      expect(replayEntry(link.search, "/rad", "teacher").backHref).toBe("/rad/usporedba?ranija=" + expected);
    }
  } finally {
    history.replaceState(null, "", previous);
    await act(async () => root.unmount());
    host.remove();
  }
});
