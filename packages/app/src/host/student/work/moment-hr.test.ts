import { describe, expect, it } from "vitest";

import { momentHr } from "./frame";

describe("momentHr", () => {
  it("writes hours and minutes below ten with a leading zero", () => {
    expect(momentHr("2026-11-08T11:06:00.000Z")).toBe("8. 11. 2026., 12:06");
    expect(momentHr("2026-07-01T06:00:00.000Z")).toBe("1. 7. 2026., 08:00");
  });

  it("keeps the faculty's time zone and two-digit minutes", () => {
    expect(momentHr("2026-11-08T22:59:00.000Z")).toBe("8. 11. 2026., 23:59");
  });

  it("gives nothing for an unreadable moment", () => {
    expect(momentHr("nije datum")).toBeNull();
  });
});
