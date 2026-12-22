// ED-OGL-3: every command of the sample is either answered by one of ours or left out with a reason, never faked.
import { describe, expect, it } from "vitest";

import { COMMAND_GROUP, PALETTE_GROUPS } from "./palette-groups";
import { SAMPLE_COMMANDS } from "./sample-commands";

describe("the sample's command table (ED-OGL-3)", () => {
  it("holds at least 100 commands, in the sample's groups, each id once per group", () => {
    expect(SAMPLE_COMMANDS.length).toBeGreaterThanOrEqual(100);
    for (const c of SAMPLE_COMMANDS) expect(PALETTE_GROUPS).toContain(c.group);
    const keys = SAMPLE_COMMANDS.map((c) => `${c.group}/${c.id}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("links a command to one of our grouped palette ids, or gives the reason it is missing", () => {
    for (const c of SAMPLE_COMMANDS) {
      if (c.ours !== null) expect(COMMAND_GROUP[c.ours], c.id).toBeDefined();
      else expect(c.reason, c.id).toBeTruthy();
    }
  });
});
