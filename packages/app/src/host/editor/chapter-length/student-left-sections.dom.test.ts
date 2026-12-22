// @vitest-environment jsdom
import { isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { PersonalSteps } from "./PersonalSteps";
import { studentLeftSections } from "./student-left-sections";

// STU-PLANER: the plan sits in "Napredak" of a course work only.
function holds(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some(holds);
  if (!isValidElement<{ children?: ReactNode }>(node)) return false;
  return node.type === PersonalSteps || holds(node.props.children);
}

describe("student left panel", () => {
  it("adds Moj plan to a course work and not to a mentored one", () => {
    expect(holds(studentLeftSections("rad-1", "dok-1", null, null, true).progress)).toBe(true);
    expect(holds(studentLeftSections("rad-2", "dok-2", null, null, false).progress)).toBe(false);
  });
});
