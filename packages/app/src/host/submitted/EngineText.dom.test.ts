// @vitest-environment jsdom
// The copy of the engine's drawing: a citation's text is drawn by CSS in the editor, so the copy must carry it as text.
import { afterEach, describe, expect, it } from "vitest";

import { fillFrom } from "./EngineText";

const engineWith = (citation: string) => {
  const engine = document.createElement("div");
  engine.innerHTML = `<p data-node-id="b1">Vrt opstaje ${citation} dugo.</p>`;
  return engine;
};
const filled = (engine: HTMLElement) => {
  const holder = document.createElement("p");
  document.body.append(holder);
  fillFrom(engine, holder, "b1", undefined, "");
  return holder;
};
afterEach(() => document.body.replaceChildren());

describe("a citation in the copied text", () => {
  it("is real text that is not counted as the author's", () => {
    const holder = filled(engineWith('<span class="cite" contenteditable="false" data-cite-label="(Primjer, 2024)"></span>'));
    const cite = holder.querySelector<HTMLElement>(".cite")!;
    expect(holder.textContent).toBe("Vrt opstaje (Primjer, 2024) dugo.");
    expect(cite.hasAttribute("data-atom")).toBe(true);
    expect(cite.hasAttribute("data-cite-label")).toBe(false);
    expect(cite.firstElementChild?.tagName).toBe("SPAN");
  });

  it("is a raised number in a footnote style", () => {
    const holder = filled(engineWith('<span class="cite cite-fn" contenteditable="false" data-cite-label="1"></span>'));
    expect(holder.querySelector("sup")?.textContent).toBe("1");
  });

  it("follows the engine when the style arrives later, and leaves the engine's drawing alone", () => {
    const engine = engineWith('<span class="cite" contenteditable="false" data-cite-label="(Primjer, 2024)"></span>');
    filled(engine);
    const drawn = engine.querySelector<HTMLElement>(".cite")!;
    expect(drawn.dataset.citeLabel).toBe("(Primjer, 2024)");
    drawn.dataset.citeLabel = "[1]";
    expect(filled(engine).textContent).toBe("Vrt opstaje [1] dugo.");
  });
});
