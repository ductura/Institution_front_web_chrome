import { describe, expect, it, vi } from "vitest";

import { copyText, textToCopy } from "./copy-text";

describe("copyText", () => {
  it("prefers the selection and falls back to the whole text", () => {
    expect(textToCopy("odabir", "cijeli")).toBe("odabir");
    expect(textToCopy("  ", "cijeli")).toBe("cijeli");
  });
  it("copies through the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyText("odabir", "cijeli", { writeText })).toEqual({ kind: "copied", text: "odabir" });
    expect(writeText).toHaveBeenCalledWith("odabir");
  });
  it("falls back to manual copy when refused or missing", async () => {
    expect(await copyText("", "cijeli", { writeText: () => Promise.reject(new Error("no")) })).toEqual({ kind: "manual", text: "cijeli" });
    expect(await copyText("", "cijeli", undefined)).toEqual({ kind: "manual", text: "cijeli" });
  });
  it("reports nothing to copy", async () => {
    expect(await copyText("", " ", { writeText: vi.fn() })).toEqual({ kind: "empty" });
  });
});
