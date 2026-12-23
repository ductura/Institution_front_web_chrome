// @vitest-environment jsdom
// ED-133: the page gaps are widgets between blocks; the document and its text never change. Invented text.
import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";

import { GAP_CLASS, gapElement, PAGED_KEY, pagedPlugin } from "./paged-plugin";
import { defaultPageView, keepPageView, readPageView, watchPageView } from "./paged";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*", toDOM: () => ["p", 0] },
    text: {},
  },
});

const docOf = (...texts: string[]) => schema.node("doc", null, texts.map((t) => schema.node("paragraph", null, t ? [schema.text(t)] : [])));

function viewOf() {
  const place = document.createElement("div");
  document.body.append(place);
  const state = EditorState.create({ doc: docOf("Prvi odlomak.", "Drugi odlomak.", "Treći odlomak."), plugins: [pagedPlugin()] });
  return new EditorView(place, { state });
}

describe("page gaps", () => {
  it("draws a gap with the number of the page that ends, hidden from readers", () => {
    const gap = gapElement(3, "right");
    expect(gap.classList.contains(GAP_CLASS)).toBe(true);
    expect(gap.getAttribute("aria-hidden")).toBe("true");
    expect(gap.contentEditable).toBe("false");
    expect(gap.dataset.align).toBe("right");
    expect(gap.textContent).toBe("3");
  });

  it("puts the gaps between blocks and the last number after the text", () => {
    const view = viewOf();
    const second = view.state.doc.child(0).nodeSize;
    view.dispatch(view.state.tr.setMeta(PAGED_KEY, { breaks: [{ pos: second, page: 2 }], pages: 2, align: "center" }));
    const gaps = [...view.dom.parentElement!.querySelectorAll(`.${GAP_CLASS}`)];
    expect(gaps.map((g) => g.textContent)).toEqual(["1", "2"]);
    expect(gaps[0]?.nextElementSibling?.textContent).toBe("Drugi odlomak.");
    expect(view.state.doc.textContent).toBe("Prvi odlomak.Drugi odlomak.Treći odlomak.");
    view.destroy();
  });

  it("keeps a gap before its block while text is typed above", () => {
    const view = viewOf();
    const second = view.state.doc.child(0).nodeSize;
    view.dispatch(view.state.tr.setMeta(PAGED_KEY, { breaks: [{ pos: second, page: 2 }], pages: 2, align: "center" }));
    view.dispatch(view.state.tr.insertText("Novo ", 1));
    expect(PAGED_KEY.getState(view.state)?.breaks[0]?.pos).toBe(second + 5);
    view.destroy();
  });

  it("keeps every gap in front of its block through plain typing above and below, and after a split", () => {
    const view = viewOf();
    const second = view.state.doc.child(0).nodeSize;
    view.dispatch(view.state.tr.setMeta(PAGED_KEY, { breaks: [{ pos: second, page: 2 }], pages: 2, align: "center" }));
    const gapsBefore = () => [...view.dom.parentElement!.querySelectorAll(`.${GAP_CLASS}`)].map((g) => g.nextElementSibling?.textContent ?? "(end)");
    expect(gapsBefore()).toEqual(["Drugi odlomak.", "(end)"]);
    for (const ch of "novo") view.dispatch(view.state.tr.insertText(ch, 1));
    view.dispatch(view.state.tr.insertText("kraj", view.state.doc.content.size - 1));
    expect(PAGED_KEY.getState(view.state)?.breaks[0]?.pos).toBe(second + 4);
    expect(gapsBefore()[0]).toBe("Drugi odlomak.");
    expect(view.dom.parentElement!.querySelectorAll(`.${GAP_CLASS}`)).toHaveLength(2);
    view.dispatch(view.state.tr.split(3));
    expect(gapsBefore()[0]).toBe("Drugi odlomak.");
    view.destroy();
  });

  it("updates the last page, label and alignment without writing numbers into the document", () => {
    const view = viewOf();
    const before = view.state.doc.toJSON();
    const pos = view.state.doc.child(0).nodeSize;
    for (const [align, labels, fill] of [["center", ["I", 1], 16], ["right", [null, 1], 25], ["center", [1, 2], 0]] as const) {
      view.dispatch(view.state.tr.setMeta(PAGED_KEY, { breaks: [{ pos, page: 2, fill }], pages: 2, align, labels }));
      const gaps = [...view.dom.parentElement!.querySelectorAll<HTMLElement>("." + GAP_CLASS)];
      expect(gaps.map((gap) => gap.textContent)).toEqual(labels.map((label) => String(label ?? "")));
      expect(gaps[1]?.dataset.align).toBe(align);
      expect(gaps[0]?.style.paddingTop).toBe(fill ? fill + "px" : "");
    }
    expect(view.state.doc.toJSON()).toEqual(before);
    view.destroy();
  });

  it("leaves the last paragraph editable and clears the external footer when the view closes", () => {
    const view = viewOf();
    const host = view.dom.parentElement!;
    view.dispatch(view.state.tr.setMeta(PAGED_KEY, { breaks: [], pages: 1, endFill: 700, align: "center" }));
    expect(view.dom.lastElementChild?.tagName).toBe("P");
    const footer = host.querySelector<HTMLElement>("[data-end]")!;
    expect(footer.previousElementSibling).toBe(view.dom);
    expect(footer.style.paddingTop).toBe("700px");
    view.dispatch(view.state.tr.insertText("Početak ", 1));
    expect(host.querySelector("[data-end]")).toBe(footer);
    view.destroy();
    expect(host.querySelector("[data-end]")).toBeNull();
  });

  it("draws nothing before the sheet is measured", () => {
    const view = viewOf();
    expect(view.dom.parentElement!.querySelectorAll(`.${GAP_CLASS}`)).toHaveLength(0);
    view.destroy();
  });
});

describe("the choice", () => {
  it("opens the pages with the title page on a computer and the readable sheet on a phone", () => {
    window.localStorage.removeItem("ductura:editor:paged");
    const width = window.innerWidth;
    window.innerWidth = 1440;
    expect(readPageView()).toBe("a4");
    window.innerWidth = 390;
    expect(readPageView()).toBe("paper");
    window.innerWidth = width;
    expect([760, 761].map(defaultPageView)).toEqual(["paper", "a4"]);
  });

  it("respects the person's own choice of the sheet, A4 and continuous", () => {
    window.localStorage.setItem("ductura:editor:paged", "paper");
    expect(readPageView()).toBe("paper");
    keepPageView("paper");
    expect(readPageView()).toBe("paper");
    window.localStorage.setItem("ductura:editor:paged", "1");
    expect(readPageView()).toBe("a4");
    keepPageView("continuous");
    expect(readPageView()).toBe("continuous");
    window.localStorage.removeItem("ductura:editor:paged");
  });

  it("is kept in this browser and heard by whoever follows it", () => {
    const heard: string[] = [];
    const stop = watchPageView((on) => heard.push(on));
    keepPageView("a4");
    expect(readPageView()).toBe("a4");
    keepPageView("continuous");
    stop();
    keepPageView("a4");
    expect(heard).toEqual(["a4", "continuous"]);
    expect(readPageView()).toBe("a4");
    keepPageView("continuous");
  });
});
