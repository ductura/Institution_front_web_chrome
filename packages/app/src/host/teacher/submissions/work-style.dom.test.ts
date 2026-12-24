// @vitest-environment jsdom
// DOD-E5 (D-332): the opened version is drawn in the style of its work; a failed read says so. Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { fakeSubmissionsPort } from "./fake-port";
import { submissionsMessages } from "./messages.hr";
import TeacherSubmissions from "./TeacherSubmissions";
import { DEFAULT_REFERENCE_STYLE, type WorkStylePort } from "./work-style";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function open(row: number, workStyle: WorkStylePort): Promise<string> {
  const host = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    createRoot(host).render(createElement(TeacherSubmissions, { port: fakeSubmissionsPort(), assignmentId: "izmisljeni-zadatak", workStyle }));
  });
  await act(async () => host.querySelectorAll<HTMLButtonElement>("button[aria-label^='Otvori verziju']")[row]!.click());
  return host.querySelector("[data-readonly]")?.textContent ?? "";
}

describe("style of an opened submission", () => {
  it("asks for the style of the row's work and shows the text without a notice", async () => {
    const read = vi.fn<WorkStylePort>(async () => ({ kind: "ready", style: DEFAULT_REFERENCE_STYLE }));
    expect(await open(0, read)).not.toContain(submissionsMessages.styleFailed);
    expect(read).toHaveBeenCalledWith("dok-izmisljeni-1");
  });

  it("says that the style could not be loaded and still shows the text", async () => {
    const shown = await open(0, async () => ({ kind: "failed" }));
    expect(shown).toContain(submissionsMessages.styleFailed);
    expect(shown.length).toBeGreaterThan(submissionsMessages.styleFailed.length + 40);
  });

  it("does not ask for a row without a work", async () => {
    const read = vi.fn<WorkStylePort>(async () => ({ kind: "failed" }));
    await open(1, read);
    expect(read).not.toHaveBeenCalled();
  });
});
