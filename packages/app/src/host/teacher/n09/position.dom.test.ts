// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { endSessions, ENDED_KEY } from "@/client/session-marks";
import { positionScope, useReplayPosition } from "./useReplayPosition";

it("never restores the replay position after the session has ended", async () => {
  const session = { tag: "synthetic-replay", at: 1 };
  const key = positionScope(session.tag, "student", "example");
  function Open() {
    useReplayPosition(key, 9, true, 4, session);
    return null;
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("crypto", { subtle: { digest: async () => new Uint8Array([0x12]).buffer } });
  const root = createRoot(document.createElement("div"));
  const storageKey = "ductura.replay.step.12";
  try {
    await act(async () => root.render(createElement(Open)));
    window.dispatchEvent(new Event("pagehide"));
    expect(sessionStorage.getItem(storageKey)).toBe("4");
    endSessions(localStorage, [session.tag]);
    sessionStorage.removeItem(storageKey);
    window.dispatchEvent(new Event("pagehide"));
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  } finally {
    act(() => root.unmount());
    localStorage.removeItem(ENDED_KEY);
    vi.unstubAllGlobals();
  }
  expect(sessionStorage.getItem(storageKey)).toBeNull();
});
