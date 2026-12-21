import { expect, test } from "vitest";

import { spaced } from "./dates";

test("the dotted date is spaced and loses its leading zeros; other formats stay", () => {
  expect(spaced("05.10.2026.")).toBe("5.\u00a010.\u00a02026.");
  expect(spaced("15.01.2027.")).toBe("15.\u00a01.\u00a02027.");
  for (const other of ["2026-10-05", "05/10/2026", "5. listopada 2026."]) expect(spaced(other)).toBe(other);
});
