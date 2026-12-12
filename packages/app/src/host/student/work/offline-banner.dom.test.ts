// @vitest-environment jsdom
// STU-BEZ-MREZE: the offline note of the student's pages outside the editor says what the page shows and that
// changes wait for the network, follows the network, and is placed only where the editor's own note is not.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { offlineOwnFrame, StudentOfflineBanner } from "./offline-banner";
import { workText } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let mount: HTMLDivElement | null = null;
let onLine = true;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); root = null; mount = null; vi.restoreAllMocks(); });

async function render(online: boolean) {
  onLine = online;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => onLine);
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(h(StudentOfflineBanner)); });
}

describe("StudentOfflineBanner", () => {
  it("renders nothing online", async () => {
    await render(true);
    expect(mount!.innerHTML).toBe("");
  });

  it("says the page shows what was last loaded, not the editor's sentence, politely", async () => {
    await render(false);
    const note = mount!.querySelector('[role="status"]');
    expect(note!.textContent).toBe(`${workText.offlineLead} ${workText.offlinePageBody}`);
    expect(note!.textContent).not.toContain(workText.offlineBody);
  });

  it("appears when the network goes and leaves when it comes back", async () => {
    await render(true);
    onLine = false;
    await act(async () => { window.dispatchEvent(new Event("offline")); });
    expect(mount!.querySelector('[role="status"]')).not.toBeNull();
    onLine = true;
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(mount!.innerHTML).toBe("");
  });
});

describe("offlineOwnFrame", () => {
  it("is true for the submission's steps", () => {
    for (const step of ["", "/pregled", "/izjava", "/slanje", "/potvrda"]) expect(offlineOwnFrame(`/student/radni-prostor/a1/predaja${step}`)).toBe(true);
  });

  it("is false for the workspace, which has the editor's own note, and for other pages", () => {
    for (const route of [
      "/student/radni-prostor/a1",
      "/student/radni-prostor/a1/kako-vidi-nastavnik",
      "/student/moji-zadaci",
      "/student/nastavi-pisati",
      "/nastavnik/rad/a1/predaja",
      "/rad/a1/predaja",
    ]) expect(offlineOwnFrame(route)).toBe(false);
  });
});
