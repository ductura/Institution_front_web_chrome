// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { rubricMarksHr, workGradeHr } from "../work/rubric/messages.hr";
import { focusGrading, gradingTarget } from "./grading-keys";

const ev = (over: Partial<Parameters<typeof gradingTarget>[0]>) =>
  ({ key: "k", altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, defaultPrevented: false, isComposing: false, ...over });

afterEach(() => { document.body.innerHTML = ""; });

describe("gradingTarget", () => {
  it("maps Alt+K and Alt+G, in either case", () => {
    expect(gradingTarget(ev({ key: "k" }))).toBe("criteria");
    expect(gradingTarget(ev({ key: "G" }))).toBe("grade");
  });
  it("ignores plain keys, AltGr, Ctrl, Meta, Shift, repeats, handled and composing events and other letters", () => {
    for (const over of [{ altKey: false }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { repeat: true },
      { defaultPrevented: true }, { isComposing: true }, { key: "x" }]) expect(gradingTarget(ev(over))).toBeNull();
  });
});

describe("focusGrading", () => {
  const page = (tools: boolean) => {
    document.body.innerHTML = tools
      ? `<div data-tool="tools"><details><summary>x</summary>
          <section aria-label="${rubricMarksHr.heading}"></section><section aria-label="${workGradeHr.heading}"></section></details></div>`
      : "<div></div>";
    return document.body;
  };
  it("opens the fold and focuses the asked section", () => {
    const root = page(true);
    expect(focusGrading(root, "grade")).toBe(true);
    expect(root.querySelector("details")?.hasAttribute("open")).toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(workGradeHr.heading);
    expect(focusGrading(root, "criteria")).toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(rubricMarksHr.heading);
  });
  it("tries again on the next frame while the unfolding fold still refuses focus", async () => {
    const root = page(true);
    const section = root.querySelector<HTMLElement>(`section[aria-label="${workGradeHr.heading}"]`)!;
    vi.spyOn(section, "focus").mockImplementationOnce(() => {});
    focusGrading(root, "grade");
    expect(document.activeElement).not.toBe(section);
    await vi.waitFor(() => expect(document.activeElement).toBe(section));
  });
  it("says false when the area or the section is not there", () => {
    expect(focusGrading(page(false), "grade")).toBe(false);
    document.body.innerHTML = '<div data-tool="tools"><details></details></div>';
    expect(focusGrading(document.body, "criteria")).toBe(false);
  });
});
