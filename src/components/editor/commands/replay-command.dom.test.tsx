// @vitest-environment jsdom
// The student's "Reprodukcija" as a command: the target and the conditions the top bar's link had.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StudentReplayHref } from "../../../../packages/app/src/host/editor/replay-target";
import { replayLink } from "../../../../packages/app/src/host/teacher/n09/entry";

import { commandGlyph } from "./command-glyphs";
import { groupOf } from "./palette-groups";
import { useReplayCommand } from "./replay-command";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HREF = "/student/radni-prostor/a-1/reprodukcija";
let root: Root | null = null;
let commands: ReturnType<typeof useReplayCommand> = [];
function Probe() { commands = useReplayCommand(); return null; }
const read = (href: string | null) => {
  root = createRoot(document.createElement("div"));
  act(() => root!.render(<StudentReplayHref.Provider value={href}><Probe /></StudentReplayHref.Provider>));
  return commands;
};
afterEach(() => { act(() => root?.unmount()); root = null; vi.restoreAllMocks(); });

describe("Reprodukcija in Svi alati", () => {
  it("opens the replay of the open work from its first step in a new tab", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const [replay, ...rest] = read(HREF);
    expect(rest).toEqual([]);
    expect(replay).toMatchObject({ id: "replay", label: "Reprodukcija", group: "Rad" });
    expect(groupOf("replay", "")).toBe("Rad");
    expect(commandGlyph("replay")).not.toBe(commandGlyph("unknown-id"));
    replay!.run();
    expect(open).toHaveBeenCalledWith(replayLink(HREF, "work", { kind: "step", index: 0 }), "_blank", "noopener");
  });

  it("is not there without a target or without a network", () => {
    expect(read(null)).toEqual([]);
    act(() => root!.unmount());
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(read(HREF)).toEqual([]);
  });
});
