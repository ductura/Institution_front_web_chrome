// DIZ S-02 (A6): an unreadable instant is left out, never shown as the raw ISO text.
import { describe, expect, it } from "vitest";

import { protoDateTime, shortDate, shortDateTime } from "./format";

describe("protoDateTime", () => {
  it("formats a real instant in Zagreb time", () => {
    expect(protoDateTime("2026-11-30T22:59:00.000Z")).toBe("30. studenoga 2026. u 23:59");
  });
  it("gives nothing for an unreadable instant, not the raw text", () => {
    expect(protoDateTime("not-a-date")).toBe("");
  });
});

describe("shortDateTime and shortDate", () => {
  it("write the Zagreb day without a year, and the time", () => {
    expect(shortDateTime("2026-12-05T13:25:00.000Z")).toBe("5. 12. u 14:25");
    expect(shortDate("2026-12-03T10:00:00.000Z")).toBe("3. 12.");
    expect(shortDateTime("2026-11-30T22:59:00.000Z")).toBe("30. 11. u 23:59");
  });
  it("give nothing for an unreadable instant", () => {
    expect(shortDateTime("not-a-date")).toBe("");
    expect(shortDate("not-a-date")).toBe("");
  });
});
