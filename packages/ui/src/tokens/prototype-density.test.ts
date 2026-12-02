// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Density by role (decision 3C): only students are airy; every other role, known or not, is compact.
const LAYER = readFileSync("src/tokens/prototype.css", "utf8");
const m = /(\.page\[data-role\][^{]*)\{/.exec(LAYER.slice(LAYER.indexOf("Density by role (decision 3C): only")));
const selector = m?.[1]?.trim() ?? "";

const densityOf = (role: string | null) => {
  const el = document.createElement("section");
  el.className = "page";
  if (role !== null) el.setAttribute("data-role", role);
  return el.matches(selector) ? "compact" : "airy";
};

describe("density by role (3C)", () => {
  it("finds the compact selector", () => {
    expect(selector).not.toBe("");
  });
  it("student is airy", () => expect(densityOf("student")).toBe("airy"));
  it("peer_reviewer is airy", () => expect(densityOf("peer_reviewer")).toBe("airy"));
  it("a page without data-role stays airy", () => expect(densityOf(null)).toBe("airy"));
  it("an unknown role is compact", () => expect(densityOf("some_future_role")).toBe("compact"));
  it.each([
    "teacher", "admin", "mentor", "co_mentor", "member", "chair", "holder", "collaborator",
    "operator", "seminar_teacher", "assistant", "network_engineer", "institution_admin",
  ])("staff role %s is compact", (role) => expect(densityOf(role)).toBe("compact"));
  it("has no hand-maintained staff list", () => {
    expect(selector).not.toMatch(/data-role="(teacher|admin|mentor|operator)"/);
  });
});
