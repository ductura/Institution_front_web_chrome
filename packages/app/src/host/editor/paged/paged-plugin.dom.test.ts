// @vitest-environment jsdom
// ED-133: the page gaps are widgets between blocks; the document and its text never change. Invented text.
import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";

import { GAP_CLASS, gapElement, PAGED_KEY, pagedPlugin } from "./paged-plugin";
import { keepPaged, readPaged, watchPaged } from "./paged";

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
    expect(gap.className).toBe(GAP_CLASS);
    expect(gap.getAttribute("aria-hidden")).toBe("true");
    expect(gap.contentEditable).toBe("false");
    expect(gap.dataset.align).toBe("right");
    expect(gap.textContent).toBe("3");
  });

  it("puts the gaps between blocks and the last number after the text", () => {
    const view = viewOf();
    const second = view.state.doc.child(0).nodeSize;
    view.dispatch(view.state.tr.setMeta(PAGED_KEY, { breaks: [{ pos: second, page: 2 }], pages: 2, align: "center" }));
    const gaps = [...view.dom.querySelectorAll(`.${GAP_CLASS}`)];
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
    const gapsBefore = () => [...view.dom.querySelectorAll(`.${GAP_CLASS}`)].map((g) => g.nextElementSibling?.textContent ?? "(end)");
    expect(gapsBefore()).toEqual(["Drugi odlomak.", "(end)"]);
    for (const ch of "novo") view.dispatch(view.state.tr.insertText(ch, 1));
    view.dispatch(view.state.tr.insertText("kraj", view.state.doc.content.size - 1));
    expect(PAGED_KEY.getState(view.state)?.breaks[0]?.pos).toBe(second + 4);
    expect(gapsBefore()[0]).toBe("Drugi odlomak.");
    expect(view.dom.querySelectorAll(`.${GAP_CLASS}`)).toHaveLength(2);
    view.dispatch(view.state.tr.split(3));
    expect(gapsBefore()[0]).toBe("Drugi odlomak.");
    view.destroy();
  });

  it("draws nothing before the sheet is measured", () => {
    const view = viewOf();
    expect(view.dom.querySelectorAll(`.${GAP_CLASS}`)).toHaveLength(0);
    view.destroy();
  });
});

describe("the choice", () => {
  it("opens a continuous manuscript by default and respects a saved A4 choice", () => {
    window.localStorage.removeItem("ductura:editor:paged");
    expect(readPaged()).toBe(false);
    window.localStorage.setItem("ductura:editor:paged", "1");
    expect(readPaged()).toBe(true);
    keepPaged(false);
    expect(readPaged()).toBe(false);
    window.localStorage.removeItem("ductura:editor:paged");
  });

  it("is kept in this browser and heard by whoever follows it", () => {
    const heard: boolean[] = [];
    const stop = watchPaged((on) => heard.push(on));
    keepPaged(true);
    expect(readPaged()).toBe(true);
    keepPaged(false);
    stop();
    keepPaged(true);
    expect(heard).toEqual([true, false]);
    expect(readPaged()).toBe(true);
    keepPaged(false);
  });
});
