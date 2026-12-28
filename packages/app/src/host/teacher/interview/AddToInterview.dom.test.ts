// @vitest-environment jsdom
// OC-54: „Dodaj u razgovor” over a stand-in port. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AddToInterview } from "./AddToInterview";
import { addToInterviewHr as t } from "./add-to-interview.messages.hr";
import { interviewMessages } from "./messages.hr";
import { paragraphNumber } from "./paragraph-number";
import type { InterviewTeacherPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("paragraphNumber", () => {
  const blocks = [
    { id: "h", heading: true, text: "Uvod" }, { id: "a", heading: false, text: "Prvi" },
    { id: "e", heading: false, text: " " }, { id: "b", heading: false, text: "Drugi" },
  ];
  it("counts only non-empty paragraphs", () => {
    expect(paragraphNumber(blocks, "b")).toBe(2);
    expect(["h", "e", "x"].map((id) => paragraphNumber(blocks, id))).toEqual([null, null, null]);
  });
});

describe("AddToInterview", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = (addQuestion: InterviewTeacherPort["addQuestion"]) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(AddToInterview, { documentId: "d1", paragraph: 2, interviewHref: "/r", port: { addQuestion } as InterviewTeacherPort })));
    return host;
  };
  const press = async (host: HTMLElement, label: string) => {
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
  };
  const type = (host: HTMLElement, value: string) => act(() => {
    const area = host.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });

  it("sends the question with the paragraph number and links to the preparation", async () => {
    const add = vi.fn<InterviewTeacherPort["addQuestion"]>(async () => ({ kind: "ok", value: {} }));
    const host = mount(add);
    await press(host, t.add);
    await press(host, t.save);
    expect(add).not.toHaveBeenCalled();
    type(host, "  Kako je nastao ovaj dio?  ");
    await press(host, t.save);
    expect(add).toHaveBeenCalledWith("d1", { paragraphRef: "2", questionText: "Kako je nastao ovaj dio?" });
    expect(host.textContent).toContain(t.added);
    expect(host.querySelector("a")!.getAttribute("href")).toBe("/r");
  });

  it("keeps the question and says the save is not confirmed when there is no answer", async () => {
    const host = mount(async () => { throw new Error("offline"); });
    await press(host, t.add);
    type(host, "Pitanje");
    await press(host, t.save);
    expect(host.textContent).toContain(interviewMessages.unconfirmed);
    expect(host.querySelector("textarea")!.value).toBe("Pitanje");
  });
});
