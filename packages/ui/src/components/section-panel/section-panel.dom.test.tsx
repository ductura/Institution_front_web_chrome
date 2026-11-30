// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { Card } from "../Card";
import { SectionPanel } from "./SectionPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

describe("SectionPanel (8A + 1A)", () => {
  it("is a region named by its h2 and holds a Card as a glass child", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<SectionPanel title="Moji radovi"><Card title="Esej o Marulu">Skica</Card></SectionPanel>));
    const section = document.querySelector("section")!;
    const h2 = section.querySelector("h2")!;
    expect(h2.textContent).toBe("Moji radovi");
    expect(section.getAttribute("aria-labelledby")).toBe(h2.id);
    expect(section.querySelector("section h3")?.textContent).toBe("Esej o Marulu");
  });
});
