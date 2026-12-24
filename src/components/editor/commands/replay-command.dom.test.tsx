// @vitest-environment jsdom
// The student's "Reprodukcija" as a command: the target and the conditions the top bar's link had, through a real link.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StudentReplayHref } from "../../../../packages/app/src/host/editor/replay-target";
import { replayLink } from "../../../../packages/app/src/host/shared/replay-entry/entry";

import { commandGlyph } from "./command-glyphs";
import { groupOf } from "./palette-groups";
import { useReplayCommand } from "./replay-command";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HREF = "/student/radni-prostor/a-1/reprodukcija";
let root: Root | null = null;
let commands: ReturnType<typeof useReplayCommand>["commands"] = [];
function Probe() { const replay = useReplayCommand(); commands = replay.commands; return replay.link; }
const read = (href: string | null) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<StudentReplayHref.Provider value={href}><Probe /></StudentReplayHref.Provider>));
  return commands;
};
const link = () => document.querySelector<HTMLAnchorElement>("a[data-replay-command]");
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); vi.restoreAllMocks(); });

describe("Reprodukcija in Svi alati", () => {
  it("follows a real link to the first step of the open work, in a new tab without an opener", () => {
    const [replay, ...rest] = read(HREF);
    expect(rest).toEqual([]);
    expect(replay).toMatchObject({ id: "replay", label: "Reprodukcija", group: "Rad" });
    expect(groupOf("replay", "")).toBe("Rad");
    expect(commandGlyph("replay")).not.toBe(commandGlyph("unknown-id"));
    expect(link()!.getAttribute("href")).toBe(replayLink(HREF, "work", { kind: "step", index: 0 }));
    expect(link()!.target).toBe("_blank");
    expect(link()!.rel).toBe("noopener");
    // Hidden: not drawn, not a Tab stop, not read aloud. The command is its only way in.
    expect(link()!.hidden).toBe(true);
    const followed = vi.fn((event: Event) => { event.preventDefault(); });
    link()!.addEventListener("click", followed);
    replay!.run();
    expect(followed).toHaveBeenCalledTimes(1);
  });

  it("is not there without a target or without a network, and neither is its link", () => {
    expect(read(null)).toEqual([]);
    expect(link()).toBeNull();
    act(() => root!.unmount());
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(read(HREF)).toEqual([]);
    expect(link()).toBeNull();
  });

  it("goes when the network goes", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    expect(read(HREF)).toHaveLength(1);
    online.mockReturnValue(false);
    act(() => { window.dispatchEvent(new Event("offline")); });
    expect(commands).toEqual([]);
    expect(link()).toBeNull();
  });
});
