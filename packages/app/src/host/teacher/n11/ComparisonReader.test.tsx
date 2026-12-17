// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { ComparisonReader } from "./ComparisonReader";
import { diffRows } from "./model";
import { FAKE_BLOCKS } from "./fake-port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("steps through edited, removed and added passages and returns to the complete work", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const rows = diffRows([...FAKE_BLOCKS,
    { change: "removed", kind: "heading", text: "Stari naslov" },
    { change: "added", kind: "paragraph", text: "Dodatak" },
  ]);
  const click = (name: string) => act(() => host.querySelector<HTMLButtonElement>(name)!.click());
  try {
    act(() => root.render(<ComparisonReader rows={rows} from={2} to={5} paper="sheet" />));
    expect(host.textContent).toContain("Nepromijenjen odlomak.");
    click("button");
    expect(host.textContent).not.toContain("Nepromijenjen odlomak.");
    expect(host.textContent).toContain("Izmjena 1 od 3");
    expect(host.textContent).toContain("Ranija predaja V2");
    expect(host.textContent).toContain("Novija predaja V5");
    expect(host.querySelector("del")?.textContent).toContain("Stari");
    expect(host.querySelector("ins")?.textContent).toContain("Novi");
    const next = '[aria-label="Sljedeća izmjena"]';
    click(next);
    expect(host.querySelector("del")?.textContent).toBe("Stari naslov");
    expect(host.querySelector("ins")).toBeNull();
    click(next);
    expect(host.querySelector("ins")?.textContent).toBe("Dodatak");
    expect(host.querySelector(next)?.hasAttribute("disabled")).toBe(true);
    click('[aria-label="Prethodna izmjena"]');
    expect(host.textContent).toContain("Izmjena 2 od 3");
    click("button");
    expect(host.textContent).toContain("Nepromijenjen odlomak.");
  } finally { act(() => root.unmount()); }
});
