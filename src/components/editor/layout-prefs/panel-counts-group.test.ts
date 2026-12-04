import { describe, expect, it } from "vitest";

import { freshLabel } from "./panel-counts";

describe("freshLabel", () => {
  it("names the Mentor count", () => {
    expect(freshLabel(1)).toBe("1 novo");
    expect(freshLabel(3)).toBe("3 novih");
  });
});
