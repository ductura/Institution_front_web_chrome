// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DraftNotes } from "./DraftNotes";
import { parseDecisions } from "./draft-notes";
import { draftNotesHr as t } from "./draft-notes.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("DraftNotes", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  const mount = async (workId: string) => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(DraftNotes, { workId })); });
  };
  const unmount = () => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; };
  beforeEach(() => mount("rad-1"));
  afterEach(() => { unmount(); window.localStorage.clear(); });

  const fields = () => [...host.querySelectorAll("textarea")];
  const type = async (field: HTMLTextAreaElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const click = async (el: Element) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
  const addButton = () => [...host.querySelectorAll("button")].find((b) => b.textContent === t.log.add)!;

  it("keeps the strategy note with its work and not with another", async () => {
    await type(fields()[0]!, "Prvo analiza, uvod na kraju.");
    unmount();
    await mount("rad-1");
    expect(fields()[0]!.value).toBe("Prvo analiza, uvod na kraju.");
    unmount();
    await mount("rad-2");
    expect(fields()[0]!.value).toBe("");
  });

  it("logs a decision with its date and removes it again", async () => {
    expect(host.querySelector("li")).toBeNull();
    expect(addButton().disabled).toBe(true);
    await type(fields()[1]!, "Anketu mijenjam intervjuima: premalen uzorak.");
    await click(addButton());
    const time = host.querySelector("li time")!;
    expect(time.getAttribute("datetime")).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(time.textContent).toMatch(/\d{1,2}\. ?\d{1,2}\. ?\d{4}\./);
    expect(host.querySelector("li")!.textContent).toContain("premalen uzorak");
    expect(fields()[1]!.value).toBe("");
    await click(host.querySelector("li button")!);
    expect(host.querySelector("li")).toBeNull();
  });

  it("ignores stored entries that are not decisions", () => {
    expect(parseDecisions([null, { id: "a", text: "", at: "2027-01-02" }, { id: "b", text: "x", at: "nije datum" }, { id: "c", text: "y", at: "2027-01-02" }]))
      .toEqual([{ id: "c", text: "y", at: "2027-01-02" }]);
    expect(parseDecisions("x")).toEqual([]);
  });
});
