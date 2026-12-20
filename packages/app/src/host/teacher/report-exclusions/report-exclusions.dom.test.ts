// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { ACTIVE, BLOCK, DOCUMENT, RESTORED, fakePort } from "./fake";
import { exclusionText as t } from "./messages.hr";
import ReportExclusions from "./ReportExclusions";
import type { Exclusion } from "./model";
import type { ExclusionsPort } from "./port";

/** A second active exclusion, of the range 61 to 90 that the fake port offers as a candidate. */
const SECOND: Exclusion = { ...ACTIVE, exclusionId: "99999999-2222-4333-8444-555555555555", target: { kind: "origin_segment", revision: 3, blockId: BLOCK, start: 60, end: 90 } };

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

  it("a reader who cannot write only reads the record and never writes", async () => {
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

  const fill = async (host: HTMLElement) => {
    const form = host.querySelector("[data-report-exclusions-form]")!;
    const [item, reason] = Array.from(form.querySelectorAll("select"));
    await type(item!, item!.options[1]!.value);
    await type(reason!, "other");
    await type(form.querySelector("textarea")!, "Razlog.");
    await submit(form);
  };

  it("the message of a success stays after the record is read again, and the section is not remounted", async () => {
    let reads = 0;
    const { port } = fakePort({ list: async () => { reads += 1; return { kind: "ready", exclusions: [ACTIVE] }; } });
    const host = await mount(port, true);
    const section = host.querySelector("[data-report-exclusions]");
    await fill(host);
    expect(reads).toBe(2);
    expect(host.querySelector("[data-report-exclusions]")).toBe(section);
    expect(host.querySelector("[data-report-exclusions-notice]")?.textContent).toBe(t.done);
  });

  it("a 409 shows the honest message and keeps it after the record is read again", async () => {
    let reads = 0;
    const { port } = fakePort({ exclude: async () => "conflict", list: async () => { reads += 1; return { kind: "ready", exclusions: [ACTIVE] }; } });
    const host = await mount(port, true);
    await fill(host);
    expect(reads).toBe(2);
    expect(host.querySelector("[data-report-exclusions-notice]")?.textContent).toBe(t.conflict);
    expect(host.querySelector("[data-report-exclusions-error]")).toBeNull();
  });

  it("the text of a restoration does not carry over to another exclusion", async () => {
    const second = { ...ACTIVE, exclusionId: "99999999-2222-4333-8444-555555555555" };
    const { port } = fakePort({ list: async () => ({ kind: "ready", exclusions: [ACTIVE, second] }) });
    const host = await mount(port, true);
    const buttons = () => Array.from(host.querySelectorAll<HTMLButtonElement>("[data-report-exclusions-restore] > div > button"));
    await act(async () => { buttons()[0]!.click(); });
    await type(host.querySelector("[data-report-exclusions-restore] textarea")!, "Za prvu.");
    await act(async () => { buttons()[1]!.click(); });
    expect(host.querySelector<HTMLTextAreaElement>("[data-report-exclusions-restore] textarea")!.value).toBe("");
  });

  it("a 409 on the last free item stays said after the refresh shows it excluded by someone else, and takes the focus", async () => {
    let reads = 0;
    const { port } = fakePort({
      exclude: async () => "conflict",
      list: async () => { reads += 1; return { kind: "ready", exclusions: reads === 1 ? [ACTIVE, RESTORED] : [ACTIVE, RESTORED, SECOND] }; },
    });
    const host = await mount(port, true);
    await fill(host);
    expect(reads).toBe(2);
    expect(host.querySelector("[data-report-exclusions-candidates=none]")?.textContent).toBe(t.noCandidates);
    const notice = host.querySelector("[data-report-exclusions-notice]");
    expect(notice?.textContent).toBe(t.conflict);
    expect(notice?.getAttribute("role")).toBe("alert");
    expect(document.activeElement).toBe(notice);
    expect(host.textContent).not.toContain(t.done);
  });

  it("a 409 on a restoration stays said after the refresh shows the item already restored", async () => {
    let reads = 0;
    const { port } = fakePort({
      restore: async () => "conflict",
      list: async () => { reads += 1; return { kind: "ready", exclusions: reads === 1 ? [ACTIVE, RESTORED] : [{ ...ACTIVE, restoration: RESTORED.restoration }, RESTORED] }; },
    });
    const host = await mount(port, true);
    await act(async () => { (host.querySelector("[data-report-exclusions-restore] button") as HTMLButtonElement).click(); });
    const form = host.querySelector("[data-report-exclusions-restore] form")!;
    await type(form.querySelector("textarea")!, "Vraćam.");
    await submit(form);
    expect(reads).toBe(2);
    expect(host.querySelector("[data-report-exclusions-restore]")).toBeNull();
    const notice = host.querySelector("[data-report-exclusions-notice]");
    expect(notice?.textContent).toBe(t.conflict);
    expect(document.activeElement).toBe(notice);
  });

  it("the message of a restoration stays after its control is gone, and takes the focus", async () => {
    let reads = 0;
    const { port } = fakePort({
      list: async () => { reads += 1; return { kind: "ready", exclusions: reads === 1 ? [ACTIVE, RESTORED] : [{ ...ACTIVE, restoration: RESTORED.restoration }, RESTORED] }; },
    });
    const host = await mount(port, true);
    await act(async () => { (host.querySelector("[data-report-exclusions-restore] button") as HTMLButtonElement).click(); });
    const form = host.querySelector("[data-report-exclusions-restore] form")!;
    await type(form.querySelector("textarea")!, "Greška, vraćam.");
    await submit(form);
    expect(host.querySelector("[data-report-exclusions-restore]")).toBeNull();
    const notice = host.querySelector("[data-report-exclusions-notice]");
    expect(notice?.textContent).toBe(t.restoredDone);
    expect(document.activeElement).toBe(notice);
  });
});
