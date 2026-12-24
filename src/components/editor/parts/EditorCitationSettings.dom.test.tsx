// @vitest-environment jsdom
// ED-23 (NF2-P24): the editor's citation dialog says the style is the institution's setting and that
// FPZG applies in the pilot, but only when the style it reads is FPZG. The settings read is a fake; texts are invented.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({ next: null as null | object }));
vi.mock("./institution-citation-settings", () => ({
  readInstitutionCitationSettings: () => (read.next === null ? new Promise(() => {}) : Promise.resolve(read.next)),
}));

import { EditorCitationSettings } from "./EditorCitationSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialogs; the shared Dialog only needs `open` set.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
const NOTE = "Stil citiranja postavka je ustanove, a ne Vaš izbor u editoru.";
const FPZG_NOTE = `${NOTE} U pilotu na FPZG-u vrijedi stil FPZG.`;

describe("EditorCitationSettings", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; read.next = null; });

  const mount = async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(<EditorCitationSettings onClose={() => {}} />); });
    return document.body;
  };

  it("names the style as the institution's setting, with FPZG in the pilot", async () => {
    read.next = { kind: "settings", styleId: "fpzg", profileId: null, formattingStyle: {} };
    const body = await mount();
    expect(body.textContent).toContain("FPZG");
    expect(body.querySelector("[data-style-note]")?.textContent).toBe(FPZG_NOTE);
    expect(body.textContent).not.toContain("Editor trenutačno ne može oblikovati");
  });

  it.each([["apa", "APA"], ["fusnote", "Navodi u fusnotama"], ["mla", "mla"]])("beside the style %s says whose setting it is and never names FPZG", async (styleId, shown) => {
    read.next = { kind: "settings", styleId, profileId: null, formattingStyle: null };
    const body = await mount();
    expect(body.textContent).toContain(shown);
    expect(body.querySelector("[data-style-note]")?.textContent).toBe(NOTE);
    expect(body.textContent).not.toContain("FPZG");
    expect(body.textContent).toContain("Editor trenutačno ne može oblikovati navode i literaturu u ovom stilu.");
  });

  it("says nothing about the style before the settings are read", async () => {
    const body = await mount();
    expect(body.textContent).toContain("Učitavamo postavke citiranja.");
    expect(body.querySelector("[data-style-note]")).toBeNull();
  });

  it("says the settings are unavailable and names no style when the read fails", async () => {
    read.next = { kind: "unavailable" };
    const body = await mount();
    expect(body.querySelector('[role="alert"]')?.textContent).toBe("Postavke citiranja trenutačno nisu dostupne.");
    expect(body.textContent).not.toContain("FPZG");
    expect(body.textContent).not.toContain("Učitavamo");
    expect(body.querySelector("[data-style-note]")).toBeNull();
  });
});
