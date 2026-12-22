import { describe, expect, it } from "vitest";

import { PAGES } from "../../../routes";
import { SCREEN_FRAMES } from "../../ljuska-po-ekranu";
import { BANK_MAX, BANK_PATH, bankHasRoom, withEntry, withoutEntry } from "./model";

describe("the comment bank page is mounted", () => {
  it("is a teacher page in the routes and has a shell frame", () => {
    const page = PAGES.find((p) => p.path === BANK_PATH);
    expect(page?.roles).toEqual(["teacher"]);
    expect(SCREEN_FRAMES.some((f) => f.path === BANK_PATH)).toBe(true);
  });
  it("limits and list changes", () => {
    const e = (id: string) => ({ id, kind: "q" as const, title: "Pitanje", label: null, category: null, body: "x" });
    expect(BANK_MAX).toBe(200);
    expect(bankHasRoom(Array.from({ length: 199 }, (_, i) => e(String(i))))).toBe(true);
    expect(bankHasRoom(Array.from({ length: 200 }, (_, i) => e(String(i))))).toBe(false);
    expect(withEntry([e("a")], { ...e("a"), body: "y" })[0]?.body).toBe("y");
    expect(withEntry([e("a")], e("b"))).toHaveLength(2);
    expect(withoutEntry([e("a"), e("b")], "a").map((x) => x.id)).toEqual(["b"]);
  });
});
