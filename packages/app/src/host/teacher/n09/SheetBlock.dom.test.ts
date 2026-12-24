// @vitest-environment jsdom
// One paragraph of the replay's sheet: what the shown change took out stays readable, also when it took out everything.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";

import styles from "./Replay.module.css";
import { SheetBlock } from "./SheetBlock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const paragraph = (text: string) => ({ id: "a", type: "paragraph", children: text === "" ? [] : [{ type: "text", text, marks: [] }] }) as unknown as DocumentNodeV3;

function mount(props: Partial<Parameters<typeof SheetBlock>[0]>): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(SheetBlock, { node: paragraph(""), focus: "on", edit: null, origins: null, pasteNow: false, sources: [], ...props })));
  return host.querySelector<HTMLElement>('[data-node-id="a"]')!;
}

describe("a paragraph of the replay's sheet", () => {
  it("shows the text a change removed when nothing is left in the paragraph, with the caret after it", () => {
    const p = mount({ edit: { start: 0, removed: "Cijela rečenica.", inserted: "" } });
    expect(p.querySelector("del")!.textContent).toBe("Cijela rečenica.");
    expect(p.querySelector("del + [aria-hidden=true]")!.className).toBe(styles.caret);
    // Removed words are no text of the work as it stands.
    expect(p.querySelector("[data-replay-text]")).toBeNull();
  });

  it("stays empty when the shown change removed nothing from it", () => {
    expect(mount({}).childNodes).toHaveLength(0);
  });

  it("marks a paste as inserted text, the same way as every other kind", () => {
    const p = mount({ node: paragraph("Citat."), edit: { start: 0, removed: "", inserted: "Citat." }, origins: Array<"pasted">(6).fill("pasted"), pasteNow: true });
    expect(p.querySelector("ins")!.textContent).toBe("Citat.");
    expect(p.querySelector("ins")!.className).toBe(styles.pasted);
  });
});
