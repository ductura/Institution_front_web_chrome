// @vitest-environment jsdom
import { Schema } from "@tiptap/pm/model";
import { describe, expect, it, vi } from "vitest";

import type { Sheet } from "./page-jump";
import { drawTile, tileLines, watchSheets } from "./page-tiles";

const schema = new Schema({ nodes: {
  doc: { content: "block+" }, text: {},
  paragraph: { group: "block", content: "text*" }, heading: { group: "block", content: "text*" },
} });
const block = (type: "paragraph" | "heading", text: string) => schema.node(type, null, text ? [schema.text(text)] : []);
const doc = schema.node("doc", null, [block("heading", "Ogledni uvod"), block("paragraph", "Prvi list. Drugi list."), block("paragraph", "")]);
const sheet = (kind: Sheet["kind"], index: number): Sheet => ({ kind, index, key: `${kind}-${index}`, label: "", start: null as unknown as Element });
/** The cut falls inside the paragraph, after its first sentence. */
const cut = doc.child(0).nodeSize + 1 + "Prvi list. ".length;

describe("IDE-V10: the words of the page thumbnails", () => {
  it("gives each body sheet its own words and the title page and contents none", () => {
    expect(tileLines(doc, [{ pos: cut }], [sheet("cover", 1), sheet("contents", 2), sheet("body", 3), sheet("body", 4)])).toEqual([
      [], [],
      [{ heading: true, text: "Ogledni uvod" }, { heading: false, text: "Prvi list." }],
      [{ heading: false, text: "Drugi list." }],
    ]);
  });

  it("gives no words when the sheets and the cuts do not agree", () => {
    expect(tileLines(doc, [], [sheet("body", 1), sheet("body", 2)])).toEqual([[], []]);
  });

  it("keeps a thumbnail short on a long sheet", () => {
    const long = schema.node("doc", null, Array.from({ length: 40 }, () => block("paragraph", "riječ ".repeat(100))));
    const [lines] = tileLines(long, [], [sheet("body", 1)]);
    expect(lines).toHaveLength(12);
    expect(lines![0]!.text.length).toBe(160);
  });
});

describe("IDE-V10: measured sheet thumbnails", () => {
  it("places even the thirteenth block at its measured position and stops at the page cut", () => {
    const article = document.createElement("article");
    article.dataset.pages = "";
    article.innerHTML = "<p>Redak</p>".repeat(12) + '<p>Kraj</p><div class="ductura-page-gap"><span class="ductura-page-gap__f"></span></div><p>Dalje</p>';
    article.getBoundingClientRect = () => new DOMRect(20, 30, 420, 1200);
    article.querySelector("span")!.getBoundingClientRect = () => new DOMRect(20, 600, 420, 24);
    const canvas = document.createElement("canvas");
    canvas.height = 297;
    const ctx = { scale: vi.fn(), translate: vi.fn(), fillText: vi.fn() };
    vi.spyOn(canvas, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const range = document.createRange();
    range.getClientRects = () => [new DOMRect(80, 520, 100, 20)] as unknown as DOMRectList;
    const spy = vi.spyOn(document, "createRange").mockReturnValue(range);
    try {
      expect(drawTile(canvas, article)).toBe(true);
      expect(ctx.scale).toHaveBeenCalledWith(0.5, 0.5);
      expect(ctx.translate).toHaveBeenCalledWith(-20, -30);
      expect(ctx.fillText).toHaveBeenCalledTimes(13);
      expect(ctx.fillText).toHaveBeenLastCalledWith("Kraj", 80, 530, 100);
    } finally {
      spy.mockRestore();
      article.remove();
    }
  });

  it("restores compact margins at zoom and reads all wrapped lines together", () => {
    const article = document.createElement("article");
    article.dataset.pages = "a4";
    document.body.append(article);
    article.style.cssText = "--pg-w: 840px; --pg-mt: 80px; --pg-mb: 60px";
    article.innerHTML = '<span class="ductura-page-gap__h"></span><p>Riječ '.concat("Riječ ".repeat(29),
      '</p><div class="ductura-page-gap"><span class="ductura-page-gap__f" hidden></span><span class="ductura-page-gap__g"></span></div>');
    article.getBoundingClientRect = () => new DOMRect(20, -500, 420, 1200);
    const start = article.firstElementChild!;
    start.getBoundingClientRect = () => new DOMRect(20, 140, 420, 0);
    article.querySelector(".ductura-page-gap__g")!.getBoundingClientRect = () => new DOMRect(20, 664, 420, 6);
    const canvas = document.createElement("canvas");
    canvas.height = 297;
    const ctx = { scale: vi.fn(), translate: vi.fn(), fillText: vi.fn() };
    vi.spyOn(canvas, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const range = document.createRange();
    const boxes = Array.from({ length: 30 }, (_, i) => new DOMRect(60, 140 + i * 16, 40, 14));
    range.getClientRects = vi.fn(() => boxes as unknown as DOMRectList);
    const spy = vi.spyOn(document, "createRange").mockReturnValue(range);
    try {
      expect(drawTile(canvas, start)).toBe(true);
      expect(ctx.scale).toHaveBeenCalledWith(0.5, 0.5);
      expect(ctx.translate).toHaveBeenCalledWith(-20, -100);
      expect(ctx.fillText).toHaveBeenCalledTimes(30);
      expect(ctx.fillText).toHaveBeenLastCalledWith("Riječ", 60, 611, 40);
      expect(range.getClientRects).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      article.remove();
    }
  });

  it("refreshes after image decoding and a new page cut, then stops on close", async () => {
    const article = document.createElement("article");
    const image = document.createElement("canvas");
    article.append(image);
    const refresh = vi.fn();
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const stop = watchSheets(article, refresh);
    try {
      image.width = 600;
      image.height = 800;
      await Promise.resolve();
      await nextFrame();
      expect(refresh).toHaveBeenCalledTimes(1);
      article.insertAdjacentHTML("beforeend", '<div class="ductura-page-gap"></div>');
      await Promise.resolve();
      await nextFrame();
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      stop();
    }
    image.width = 0;
    await nextFrame();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("keeps the fallback when the editor has not rendered the sheet", () => {
    const article = document.createElement("article");
    article.dataset.pages = "";
    article.innerHTML = '<div class="long-chapter-placeholder"></div>';
    expect(drawTile(document.createElement("canvas"), article)).toBe(false);
  });
});
