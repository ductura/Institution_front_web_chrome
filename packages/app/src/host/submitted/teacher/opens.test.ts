import { describe, expect, it } from "vitest";
import { opensReader } from "./opens";

describe("the view a submitted work opens in", () => {
  it.each([["", ""], ["?prikaz=predano", ""]])("the reader for \"%s%s\"", (search, hash) => {
    expect(opensReader({ search, hash })).toBe(true);
  });
  it.each([["?prikaz=mentorski", ""], ["?prikaz=mentorski&komentar=1", ""], ["?studio=1", ""], ["?povijest=1", ""], ["?sesija=2026-12-01T10:00:00.000Z", "#odabrana-sesija"], ["", "#komentari"]])(
    "the mentor's view for \"%s%s\"", (search, hash) => {
      expect(opensReader({ search, hash })).toBe(false);
    });
});
