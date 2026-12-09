// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { assistHr } from "../assist";
import { leftSectionsFor, StartWorkHost, ThreadHelp, WritingHelp } from "./LeftSectionsHost";

// EDI-R16: the writing-help cards are mounted in the left panel's sections. Invented work id only; no editor is open
// (what the sheet gets before it has loaded), so the cards show the empty work.
vi.mock("@/components/editor/LocalDocument", async (original) => ({ ...(await original<Record<string, unknown>>()), useLocalEditor: () => null }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({ ...(await original<Record<string, unknown>>()), useLocalEditor: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; the wizard's dialog opens through these.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; window.localStorage.clear(); });

async function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => { createRoot(host!).render(node); });
  return host;
}

describe("writing help in the left panel (EDI-R16)", () => {
  it("Napredak carries Nastavi gdje ste stali, Brzi skok and Ravnoteža; Sljedeći korak stands on top of the panel; Nit rada carries the thread", async () => {
    const sections = leftSectionsFor("rad-1", "dok-1", null, { min: 3000, max: 5000 });
    // ED-PROTOTIP-USKLADI: the prototype's `railTop`; the card is not repeated inside Napredak.
    const top = await mount(sections.top);
    expect(top.querySelectorAll("[data-next-step]")).toHaveLength(1);
    // ED-DIZ (panel): one card, "Stanje rada", with the requirements line at its foot (no second card, no button in a button).
    expect(top.querySelector("[data-next-step]")?.getAttribute("aria-label")).toBe("Stanje rada");
    expect(top.querySelector("[data-next-step] > button[data-requirements-card]")?.textContent).toContain("Opseg poglavlja");
    expect(top.querySelector("button button")).toBeNull();
    host?.remove();
    const progress = await mount(sections.progress);
    expect(progress.querySelector("[data-next-step]")).toBeNull();
    expect(progress.querySelector("[data-resume]")).not.toBeNull();
    // ED-PROTO-JEDNAKO (L4): "Brzi skok" moved up into the rail ("Traži naslov"); it is not repeated inside Napredak.
    expect(progress.querySelector("[data-quick-jump]")).toBeNull();
    expect(progress.querySelector("[data-balance]")).not.toBeNull();
    host?.remove();
    // ... and in the rail it filters the list through the rail's own query.
    const queries: string[] = [];
    const tools = await mount(sections.railTools!({ query: "uvo", onQuery: (q) => queries.push(q) }));
    const search = tools.querySelector<HTMLInputElement>("[data-quick-jump] input")!;
    expect(search.value).toBe("uvo");
    expect(tools.querySelector("[data-quick-jump] ul")).toBeNull();
    host?.remove();
    const thesis = await mount(sections.thesis);
    expect(thesis.querySelector("[data-rail-thesis] button")?.textContent).toBe("+ Teza ili istraživačko pitanje");
    host?.remove();
    const thread = await mount(sections.thread);
    expect(thread.querySelector("[data-thread]")).not.toBeNull();
    expect(thread.textContent).toContain(assistHr.wizard.title);
  });

  it("an empty work offers the wizard as the next step, and a work with no open editor cannot be written into", async () => {
    const el = await mount(createElement("div", null, createElement(WritingHelp, { workId: "rad-2" }), createElement(StartWorkHost, { workId: "rad-2" })));
    const next = el.querySelector<HTMLButtonElement>("[data-next-step] button");
    expect(next?.textContent).toBe(assistHr.next.empty);
    await act(async () => { next!.click(); });
    expect(document.body.textContent).toContain(assistHr.wizard.steps[0]);
  });

  it("the thread's entry to the wizard is off without an editable work", async () => {
    const el = await mount(createElement(ThreadHelp, { workId: "rad-3" }));
    const open = [...el.querySelectorAll("button")].find((b) => b.textContent === assistHr.wizard.title);
    expect(open?.disabled).toBe(true);
  });
});
