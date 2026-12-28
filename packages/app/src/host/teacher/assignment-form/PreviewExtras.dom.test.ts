// @vitest-environment jsdom
// NTE-ZDK-1: template sections and rubric criteria in "Kako student vidi zadatak". Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { templateFieldHr } from "./messages.hr";
import { PreviewExtras } from "./PreviewExtras";
import type { LoadOutline } from "./TemplateField";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const level = (label: string) => ({ label, descriptor: "" });
const rubric = [
  { id: "k1", title: "Argument", levels: [level("Slabo"), level("Dobro"), level("Izvrsno")] as const },
  { id: "k2", title: " ", levels: [level(""), level(""), level("")] as const },
];
const ready: LoadOutline = async () => ({ kind: "ready", outline: { version: 1, titlePage: [], sections: [{ title: "Uvod", hint: "" }] } });

describe("PreviewExtras", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  async function mount(props: Partial<Parameters<typeof PreviewExtras>[0]>) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(h(PreviewExtras, { rubric: [], useTemplate: false, workType: "essay", load: ready, ...props })); });
    return host;
  }

  it("shows nothing without a template and without criteria", async () => {
    expect((await mount({})).innerHTML).toBe("");
  });

  it("shows the template sections and only the named criteria", async () => {
    const host = await mount({ useTemplate: true, rubric });
    expect(host.querySelector("[data-testid='preview-template']")?.textContent).toContain("Uvod");
    expect([...host.querySelectorAll("[data-testid='preview-rubric'] li")].map((li) => li.textContent)).toEqual(["Argument (Slabo / Dobro / Izvrsno)"]);
  });

  it("says it is loading, and says when the outline cannot be read", async () => {
    const waiting = await mount({ useTemplate: true, load: () => new Promise(() => {}) });
    expect(waiting.querySelector("[role=status]")?.textContent).toBe(templateFieldHr.loading);
    act(() => root?.unmount());
    const failed = await mount({ useTemplate: true, load: async () => { throw new Error("offline"); } });
    expect(failed.textContent).toContain(templateFieldHr.unavailable);
  });
});
