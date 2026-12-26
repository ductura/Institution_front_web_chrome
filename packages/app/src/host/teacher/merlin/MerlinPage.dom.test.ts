// @vitest-environment jsdom
// N-18 when the roster cannot be read: said as such, never shown as a task without students or submissions.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import { MerlinExportPage } from "./MerlinPage";
import { merlinMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/zadatak" }, role: "teacher" } as unknown as HostValue;
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";

describe("MerlinExportPage with a failed read", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  it.each([
    ["503", async () => Response.json({}, { status: 503 })],
    ["a broken connection", async () => { throw new TypeError("Failed to fetch"); }],
  ])("says that %s left the submissions unread and offers a new read", async (_name, answer) => {
    const fetchMock = vi.fn<typeof fetch>(answer);
    vi.stubGlobal("fetch", fetchMock);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(MerlinExportPage, { assignmentId: ASSIGNMENT }))); });
    await vi.waitFor(() => expect(host.textContent).toContain(besideRetry(t.unavailable)));
    for (const claim of [t.emptyTitle, t.rosterEmpty]) expect(host.textContent).not.toContain(claim);

    const asked = fetchMock.mock.calls.length;
    const retry = [...host.querySelectorAll("button")].find((button) => button.textContent === t.retry)!;
    await act(async () => { retry.click(); });
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(asked));
  });
});
