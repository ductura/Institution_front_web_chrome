// @vitest-environment jsdom
// IDN-16: the deadlines sheet and the calendar file in English. A file of its own, so the English words are not
// loaded yet. Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { DeadlinesExport } from "./DeadlinesExport";
import { deadlineWordsEn } from "./words.en";
import type { TaskRow } from "../home/model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const task: TaskRow = {
  id: "a1", title: "Sample essay", course: "Sample course", kind: "zadatak",
  dueAt: "2099-12-15T22:59:00Z", extended: false,
  originalDueAt: "2099-12-15T22:59:00Z", typeLabel: "Essay", practice: false,
};

describe("deadlines to the calendar in English", () => {
  it("writes the sheet, the button and the event in English", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const save = vi.fn((_text: string) => {});
    act(() => root.render(createElement(DeadlinesExport, { rows: [task], save, words: deadlineWordsEn })));
    const button = host.querySelector("button")!;
    act(() => button.click());

    expect(button.textContent).toBe("Add deadlines to calendar");
    const text = host.textContent ?? "";
    expect(text).toContain("Deadlines in the file");
    expect(text).toContain("December 2099");
    expect(text).toContain("1 deadline.");
    expect(text).toContain("The file is ready for download (1).");
    expect(text).not.toMatch(/Rok|Prosinac/);
    expect(save.mock.calls[0]?.[0]).toContain("SUMMARY:Deadline: Sample essay (Sample course)");
    act(() => root.unmount());
    host.remove();
  });
});
