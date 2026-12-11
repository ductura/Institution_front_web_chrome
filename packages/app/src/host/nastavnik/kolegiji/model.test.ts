import { describe, expect, it } from "vitest";

import { codeFieldText, issueCodeHref, issuesCode } from "./model";

describe("the code field of Kolegiji i kodovi za upis", () => {
  it("tells a collaborator who issues the code, and never claims a state for an unread role", () => {
    expect(codeFieldText("collaborator", null)).toBe("Izdaje nositelj kolegija.");
    expect(codeFieldText("unknown", { kind: "valid", validUntil: "2026-12-31T22:59:00.000Z" })).toBe("Stanje koda nije dostupno. Novi kod izdajte ako ga trebate.");
  });
  it("says the holder's state, and unknown while it is unread", () => {
    expect(codeFieldText("holder", { kind: "none" })).toBe("Nema izdanog koda.");
    expect(codeFieldText("holder", null)).toContain("nije dostupno");
    expect(codeFieldText("holder", { kind: "valid", validUntil: "2026-12-31T22:59:00.000Z" })).toContain("Vrijedi do");
  });
  it("offers the new code only to a known holder, through the card's own ?kod= entry", () => {
    expect(issuesCode(null)).toBe(false);
    expect(issueCodeHref({ id: "k 1" })).toBe("/nastavnik/moji-kolegiji/k%201?kod=k%201");
  });
});
