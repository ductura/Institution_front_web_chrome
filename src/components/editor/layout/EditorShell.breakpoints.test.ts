import { describe, expect, it } from "vitest";

import { shellBreakpoints } from "./EditorShell";
import { BREAKPOINTS } from "./layout-settings";

describe("EditorShell breakpoints", () => {
  it("keeps today's widths when none are given (the student's editor)", () => {
    expect(shellBreakpoints()).toEqual({ rail: BREAKPOINTS.rail, panel: BREAKPOINTS.panel });
    expect(shellBreakpoints()).toEqual({ rail: 1410, panel: 1160 });
  });

  it("takes narrower widths and never wider ones than the default", () => {
    expect(shellBreakpoints({ rail: 1200, panel: 920 })).toEqual({ rail: 1200, panel: 920 });
    expect(shellBreakpoints({ rail: 2000, panel: 2000 })).toEqual({ rail: 1410, panel: 1160 });
  });
});
