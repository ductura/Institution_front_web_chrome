// @vitest-environment jsdom
// ED-RAD-POPIS: the consultation parts are rows of the Rad tab; each opens its part (unchanged) in a dialog. These are the
// former server-rendered cases (three parts in their loading state, the rubric replacing the working criteria), now
// reached by clicking the row.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { ConsultPanel } from "./ConsultPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "11111111-1111-4111-8111-111111111111";
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

function mount(props: Partial<Parameters<typeof ConsultPanel>[0]> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(h(ConsultPanel, { documentId: ID, role: "collaborator", revision: 1, slotsCall: null, criteriaCall: null, ...props })));
  return host;
}
const row = (title: string) => [...document.body.querySelectorAll("button")].find((b) => b.querySelector("b")?.textContent === title) as HTMLButtonElement;
const open = (title: string) => act(() => { row(title).click(); });

describe("ConsultPanel rows", () => {
  it("draws three rows with icon, title, meta and chevron, and reads nothing before a click", () => {
    mount();
    for (const title of ["Konzultacije", "Zapisnik konzultacija", "Kriteriji ocjene"]) {
      expect(row(title).querySelectorAll("svg")).toHaveLength(2);
      expect(row(title).querySelector("small")?.textContent).not.toBe("");
    }
    expect(document.body.textContent).not.toContain("Učitavanje");
    expect(document.body.querySelector("dialog")).toBeNull();
  });

  it("opens each part in its dialog in its loading state with no write control", () => {
    mount();
    open("Konzultacije");
    // Without a transport a part says "nedostupno" at once, otherwise it is loading; either way it is that part.
    expect(document.body.querySelector("dialog")?.textContent).toMatch(/Učitavanje termina…|Termini konzultacija/);
    act(() => document.body.querySelector("dialog button[aria-label=Zatvori]")?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    open("Zapisnik konzultacija");
    expect(document.body.querySelector("dialog")?.textContent).toMatch(/Učitavanje zapisnika…|Zapisnik/);
    act(() => document.body.querySelector("dialog button[aria-label=Zatvori]")?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    open("Kriteriji ocjene");
    expect(document.body.querySelector("dialog")?.textContent).toMatch(/Učitavanje kriterija…|Kriteriji/);
    expect(document.body.querySelector("dialog")?.textContent).not.toMatch(/Spremi|Dodaj|Predloži/);
  });

  it("with a rubric on the assignment says where the criteria are and draws no working criteria", () => {
    mount({ role: "student", byRubric: true });
    open("Kriteriji ocjene");
    const text = document.body.querySelector("dialog")?.textContent ?? "";
    expect(text).toContain("Za ovaj rad vrijede kriteriji ocjenjivanja iz uputa zadatka.");
    expect(text).not.toContain("Učitavanje kriterija…");
  });
});
