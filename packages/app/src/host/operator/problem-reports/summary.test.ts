import { describe, expect, it } from "vitest";

import type { Report } from "./read";
import { countByState } from "./summary";

const reports = (...states: Report["status"][]) => states.map((status) => ({ status }) as Report);

describe("countByState", () => {
  it("counts each state of the contract", () => {
    expect(countByState(reports("received", "resolved", "received"))).toEqual([{ status: "received", count: 2 }, { status: "resolved", count: 1 }]);
  });
  it("keeps a state with no report at zero", () => {
    expect(countByState([])).toEqual([{ status: "received", count: 0 }, { status: "resolved", count: 0 }]);
  });
});
