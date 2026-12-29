import { describe, expect, it } from "vitest";
import { adaptPhase3Pack } from "./pack-adapter";

describe("copilot pack adapter", () => {
  it("maps packId and discipline", () => {
    const law = adaptPhase3Pack({ id: "law", area: "drustvene", version: "1.0.0", rules: [] });
    expect(law.packId).toBe("law");
    expect(law.discipline).toBe("law");
  });
});
