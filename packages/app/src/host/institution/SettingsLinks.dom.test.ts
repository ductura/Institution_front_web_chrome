// @vitest-environment jsdom
// DIZ-IZBORNIK-ULAZI: "Pregled ustanove" leads to the faculty's settings pages, which were reached only by typing the path.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { PAGES } from "../../routes";
import { SettingsLinks } from "./InstitutionPanels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});

describe("SettingsLinks", () => {
  it("links the settings, the stages, the work template and the theses under the base, named as their pages", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(SettingsLinks, { base: "/aplikacija" })));
    expect(host.querySelector("h2")?.textContent).toBe("Postavke i predlošci");
    const links = [...host.querySelectorAll("a")];
    const paths = ["/ustanova/postavke-fakulteta", "/ustanova/predlozak-etapa", "/ustanova/predlozak-rada", "/ustanova/zavrsni-radovi", "/ustanova/otvoreni-kolegiji", "/ustanova/nova-godina", "/ustanova/pokrivenost-profila", "/ustanova/obavijesti", "/ustanova/koristenje-sustava", "/ustanova/trag-pristupa", "/ustanova/opterecenje-mentora", "/ustanova/uvoz-nastavnika", "/ustanova/izvjesce-za-dekanat", "/ustanova/ispitni-rokovi", "/ustanova/zahtjevi-za-brisanje", "/ustanova/pravni-dodatak"];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(paths.map((path) => `/aplikacija${path}`));
    for (const [index, path] of paths.entries()) {
      const page = PAGES.find((p) => p.path === path)!;
      expect(page.roles, path).toEqual(["admin"]);
      expect(links[index]?.textContent, path).toBe(page.label);
    }
  });
});
