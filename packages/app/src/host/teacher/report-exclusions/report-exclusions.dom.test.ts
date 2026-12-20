// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { ACTIVE, DOCUMENT, fakePort } from "./fake";
import { exclusionText as t } from "./messages.hr";
import ReportExclusions from "./ReportExclusions";
import type { ExclusionsPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("ReportExclusions mounted", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (port: ExclusionsPort, canEdit: boolean) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ReportExclusions, { documentId: DOCUMENT, canEdit, port })); });
    return host;
  };
  const type = async (el: HTMLTextAreaElement | HTMLSelectElement, value: string) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype;
    await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event(el instanceof HTMLTextAreaElement ? "input" : "change", { bubbles: true })); });
  };
  const submit = async (form: Element) => { await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); };

  it("a reader who cannot write only reads the record and never asks for the candidates", async () => {
    const { port, calls } = fakePort();
    const host = await mount(port, false);
    expect(host.textContent).toContain(t.heading);
    expect(host.querySelector("form")).toBeNull();
    expect(calls.map((c) => c[0])).not.toContain("exclude");
  });

  it("the teacher cannot exclude without an item, a reason and an explanation; nothing is sent", async () => {
    const { port, calls } = fakePort();
    const host = await mount(port, true);
    const form = host.querySelector("[data-report-exclusions-form]")!;
    await submit(form);
    expect(form.textContent).toContain(t.needItem);
    const [item, reason] = Array.from(form.querySelectorAll("select"));
    await type(item!, item!.options[1]!.value);
    await submit(form);
    expect(form.textContent).toContain(t.needReason);
    await type(reason!, "quotation");
    await submit(form);
    expect(form.textContent).toContain(t.needText);
    expect(calls.some((c) => c[0] === "exclude")).toBe(false);
  });

  it("sends the chosen item, reason and text, and does not offer an item that is already excluded", async () => {
    const { port, calls } = fakePort();
    const host = await mount(port, true);
    const form = host.querySelector("[data-report-exclusions-form]")!;
    const [item, reason] = Array.from(form.querySelectorAll("select"));
    expect(Array.from(item!.options).map((o) => o.textContent)).not.toContain("x");
    await type(item!, item!.options[1]!.value);
    await type(reason!, "assignment_template");
    await type(form.querySelector("textarea")!, "  Predložak zadatka.  ");
    await submit(form);
    const sent = calls.find((c) => c[0] === "exclude")!;
    expect(sent.slice(1)).toEqual([DOCUMENT, { kind: "origin_segment", revision: 3, blockId: expect.any(String), start: 60, end: 90 }, "assignment_template", "Predložak zadatka."]);
  });

  it("shows the server's refusal instead of success", async () => {
    const { port } = fakePort({ exclude: async () => "forbidden" });
    const host = await mount(port, true);
    const form = host.querySelector("[data-report-exclusions-form]")!;
    const [item, reason] = Array.from(form.querySelectorAll("select"));
    await type(item!, item!.options[1]!.value);
    await type(reason!, "other");
    await type(form.querySelector("textarea")!, "Razlog.");
    await submit(form);
    expect(host.querySelector("[data-report-exclusions-error]")?.textContent).toBe(t.forbidden);
    expect(host.textContent).not.toContain(t.done);
  });

  it("restoring needs its own text and sends it for the exclusion", async () => {
    const { port, calls } = fakePort();
    const host = await mount(port, true);
    const button = host.querySelector("[data-report-exclusions-restore] button")!;
    await act(async () => { (button as HTMLButtonElement).click(); });
    const form = host.querySelector("[data-report-exclusions-restore] form")!;
    await submit(form);
    expect(form.textContent).toContain(t.needText);
    expect(calls.some((c) => c[0] === "restore")).toBe(false);
    await type(form.querySelector("textarea")!, "Greška, vraćam.");
    await submit(form);
    expect(calls.find((c) => c[0] === "restore")!.slice(1)).toEqual([DOCUMENT, ACTIVE.exclusionId, "Greška, vraćam."]);
  });
});
