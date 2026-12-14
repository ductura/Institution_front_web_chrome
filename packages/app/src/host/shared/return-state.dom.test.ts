// @vitest-environment jsdom
import { act, createElement as h, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ReturnContext, useReturnScroll, useReturnState, useVisits } from "./return-state";

function List() {
  const [value, set] = useReturnState("query", "");
  const [ready, show] = useState(false);
  useReturnScroll(ready);
  return h("button", { onClick: () => { set("Pokus"); show(true); } }, value);
}

function Shell({ session, list }: { session: object; list: boolean }) {
  const value = useVisits(session);
  return h(ReturnContext.Provider, { value }, list ? h(List) : null);
}

it("restores only the matching visit, after loading, without storing the query in history", async () => {
  const first = {};
  const host = document.createElement("div");
  const root = createRoot(host);
  const draw = (list: boolean, session = first) => act(async () => root.render(h(Shell, { session, list })));
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal("scrollY", 640);
  const previous = history.state;
  const url = location.href;
  try {
    history.replaceState({ router: 1 }, "");
    await draw(true);
    await act(async () => host.querySelector("button")!.click());
    window.dispatchEvent(new Event("scroll"));
    const state = history.state;
    expect(state.router).toBe(1);
    expect(JSON.stringify(state)).not.toContain("Pokus");
    await draw(false);
    history.replaceState(state, "", "/other-list");
    await draw(true);
    expect(host.textContent).toBe("");
    await draw(false);
    history.replaceState({ router: 2 }, "", url);
    await draw(true);
    expect(host.textContent).toBe("");
    await draw(false);
    history.replaceState(state, "");
    await draw(true);
    expect(host.textContent).toBe("Pokus");
    expect(scroll).not.toHaveBeenCalled();
    await act(async () => host.querySelector("button")!.click());
    expect(scroll).toHaveBeenCalledWith({ top: 640, behavior: "instant" });
    await draw(false);
    await draw(true, {});
    expect(host.textContent).toBe("");
  } finally {
    await act(async () => root.unmount());
    scroll.mockRestore();
    vi.unstubAllGlobals();
    history.replaceState(previous, "", url);
  }
});
