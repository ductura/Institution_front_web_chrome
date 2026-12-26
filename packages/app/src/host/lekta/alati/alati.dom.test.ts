// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import AlatiPage from "./AlatiPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(AlatiPage)); });
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; localStorage.clear(); });

/** Types into a React-controlled field the way a person does. */
async function type(label: string, value: string) {
  const visible = host!.querySelector('[role="tabpanel"]:not([hidden])') ?? host!;
  const field = [...visible.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
  const input = (field?.control ?? visible.querySelector(`[name="${label}"]`)) as HTMLInputElement | HTMLTextAreaElement;
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function openTab(name: string) {
  const tab = [...host!.querySelectorAll('[role="tab"]')].find((t) => t.textContent?.startsWith(name)) as HTMLElement;
  await act(async () => { tab.click(); });
}

describe("Lektini alati", () => {
  it("asks for an author and a title, then shows the citation, and sends nothing", async () => {
    let fetched = 0;
    globalThis.fetch = (async () => { fetched += 1; return new Response("{}"); }) as typeof fetch;
    await mount();
    expect(host!.textContent).toContain("Upišite naslov");
    await type("Autori", "Ogledni, Ivan");
    await type("Naslov", "Primjer knjige");
    await type("Godina", "2020");
    expect(host!.textContent).toContain("Ogledni");
    expect(host!.textContent).toContain("(Ogledni, 2020)");
    expect(host!.textContent).not.toContain("Upišite naslov");
    expect(fetched).toBe(0);
  });
  it("refuses a DOI that is not one without asking the server", async () => {
    let fetched = 0;
    globalThis.fetch = (async () => { fetched += 1; return new Response("{}"); }) as typeof fetch;
    await mount();
    // The field opens on request, takes the focus, and Escape gives it back to the action.
    const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name)!;
    const field = () => host!.querySelector<HTMLInputElement>('input[name="doi"]');
    expect(field()).toBeNull();
    await act(async () => { button("Popuni iz DOI-ja").click(); });
    expect(document.activeElement).toBe(field());
    await act(async () => { field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(button("Popuni iz DOI-ja"));
    await act(async () => { button("Popuni iz DOI-ja").click(); });
    await type("DOI", "nije doi");
    await act(async () => { button("Dohvati podatke").click(); });
    expect(host!.textContent).toContain("Ovo nije valjan DOI");
    expect(fetched).toBe(0);
  });
  it("counts cards in the counter tab", async () => {
    await mount();
    await openTab("Kartice");
    await type("Tekst", "a".repeat(1800));
    const row = [...host!.querySelectorAll("tr")].find((r) => r.querySelector("th")?.textContent === "Kartice")!;
    expect(row.querySelector("td")!.textContent).toBe("1");
  });
  it("tidies a bibliography and names the removed duplicate", async () => {
    await mount();
    await openTab("Literatura");
    await type("Popis literature", "Alfa, A. (2020). Prvo.\nAlfa, A. (2020). Prvo.");
    expect(host!.textContent).toContain("Uklonjeno duplikata: 1");
    expect(host!.textContent).toContain("Uklonjeni duplikati");
  });
  it("composes a title page and a statement only when asked for the minimum", async () => {
    await mount();
    await openTab("Naslovnica");
    expect(host!.textContent).toContain("Upišite barem naslov rada");
    await type("Naslov rada", "Ogledni naslov");
    expect(host!.textContent).toContain("Pregled naslovnice");
    await openTab("Izjava");
    expect(host!.textContent).not.toContain("Pregled izjave");
    await type("Ime i prezime", "Ivan Ogledni");
    expect(host!.textContent).toContain("Pregled izjave");
    await type("JMBAG", "0000000000");
    expect(host!.textContent).toContain("JMBAG: 0000000000");
  });
  it("remembers the chosen style and title page level, never what was typed (STE-LEK-1)", async () => {
    const select = async (name: string, value: string) => {
      const field = host!.querySelector(`select[name="${name}"]`) as HTMLSelectElement;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(field, value);
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    const valueOf = (name: string) => (host!.querySelector(`select[name="${name}"]`) as HTMLSelectElement).value;
    await mount();
    await type("Autori", "Ogledni, Ivan");
    await select("style", "ieee");
    await openTab("Naslovnica");
    await select("level", "graduate");
    act(() => root?.unmount());
    host?.remove();
    await mount();
    expect(valueOf("style")).toBe("ieee");
    await openTab("Naslovnica");
    expect(valueOf("level")).toBe("graduate");
    expect(localStorage.getItem("ductura.lekta-tools.v1")).not.toContain("Ogledni");
  });
});
