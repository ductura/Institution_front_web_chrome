// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestPdfOpen } from "./open-request";
import { AttachedPdfReader, PdfReaderHost } from "./PdfReaderHost";

const create = vi.fn();
vi.mock("@/client/source-notebook", () => ({ createSourceNote: (...a: unknown[]) => create(...a) }));
const readMarks = vi.fn(async (..._: unknown[]): Promise<unknown> => []);
const addMark = vi.fn(async (..._: unknown[]): Promise<unknown> => ({ id: "m1", paragraph: null, page: 1, quote: "Vlast je narodna.", textStart: 0, textEnd: 17, note: null }));
const removeMark = vi.fn(async (..._: unknown[]) => true);
vi.mock("@/client/source-annotations", () => ({
  readSourceAnnotations: (...a: unknown[]) => readMarks(...a),
  createSourceAnnotation: (...a: unknown[]) => addMark(...a),
  deleteSourceAnnotation: (...a: unknown[]) => removeMark(...a),
}));
const insertion = vi.fn();
vi.mock("../source-notebook/notebook", () => ({ insertNotebookCitation: (...a: unknown[]) => insertion(...a) }));
const panel = vi.fn();
vi.mock("@/components/editor/layout-prefs/open-panel", () => ({ requestPanel: (g: string) => panel(g) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLCanvasElement.prototype.getContext = (() => ({})) as never;

const SOURCE = { id: "11111111-1111-4111-8111-111111111111", label: "Autor (2020)" };
const dispatch = vi.fn();
const editor = { isDestroyed: false, isEditable: true, state: {}, view: { dispatch }, commands: { focus: vi.fn() } };
const runs = [{ str: "Vlast je narodna.", x: 20, y: 40, width: 200, height: 20 }];
const pdf = {
  count: 3,
  page: vi.fn(async () => ({ picture: { width: 400, height: 600, draw: vi.fn() }, runs })),
  text: vi.fn(),
  close: vi.fn(async () => undefined),
};

let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; vi.clearAllMocks(); });

async function mount(props: { canInsert?: boolean; supported?: boolean; open?: () => Promise<typeof pdf> } = {}) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createRoot(host!).render(createElement(PdfReaderHost, {
      documentId: "d1", editor: editor as never, sources: [SOURCE], canInsert: props.canInsert ?? true,
      supported: props.supported ?? true, open: (props.open ?? (async () => pdf)) as never,
    }));
  });
  await act(async () => { (host!.querySelector("details") as HTMLDetailsElement).open = true; host!.querySelector("details")!.dispatchEvent(new Event("toggle", { bubbles: true })); });
}

async function openFile(type = "application/pdf", name = "a.pdf") {
  const input = host!.querySelector<HTMLInputElement>("input[type=file]")!;
  const file = new File([new Uint8Array(4)], name, { type });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => { await Promise.resolve(); });
}

function select(text: string) {
  const layer = host!.querySelector("[data-testid=pdf-text-layer]")!;
  const span = layer.querySelector("span")!;
  span.textContent = text;
  const range = document.createRange();
  range.selectNodeContents(span);
  const sel = window.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
}
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); await Promise.resolve(); }); };

describe("AttachedPdfReader", () => {
  const attachment = () => new File(["pdf"], "a.pdf", { type: "application/pdf" });
  let root: ReturnType<typeof createRoot>;
  afterEach(async () => { await act(async () => root.unmount()); });

  async function mountAttached(open: () => Promise<typeof pdf>) {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const render = async (file: File, source = SOURCE) => {
      await act(async () => root.render(createElement(AttachedPdfReader, { file, source, open: open as never })));
    };
    const file = attachment();
    await render(file);
    const details = host.querySelector("details")!;
    const toggle = async (expanded: boolean) => {
      await act(async () => {
        details.open = expanded;
        details.dispatchEvent(new Event("toggle", { bubbles: true }));
      });
    };
    return { file, render, toggle, details };
  }

  it("only opens the attachment on demand and offers reading without notebook actions", async () => {
    const open = vi.fn(async () => pdf);
    const { toggle, details } = await mountAttached(open);
    expect(open).not.toHaveBeenCalled();
    await toggle(true);
    expect(host!.textContent).toContain(SOURCE.label);
    expect(host!.textContent).toContain(runs[0]!.str);
    expect(host!.querySelector("input[type=file], select")).toBeNull();
    expect([...host!.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["‹", "›", "Zatvori PDF"]);
    await click(host!.querySelector('[aria-label="Sljedeća stranica"]')!);
    await act(async () => requestPdfOpen({ file: attachment(), key: "other", page: 3 }));
    expect(host!.textContent).toContain("Stranica 2 od 3");
    expect(open).toHaveBeenCalledTimes(1);
    await click(button("Zatvori PDF"));
    expect(details.open).toBe(false);
    expect(pdf.close).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    expect(insertion).not.toHaveBeenCalled();
  });

  it("opens straight on the page it was given", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const open = vi.fn(async () => pdf);
    await act(async () => root.render(createElement(AttachedPdfReader, { file: attachment(), source: SOURCE, start: 2, open: open as never })));
    expect(host.querySelector("details")!.open).toBe(true);
    expect(host.textContent).toContain("Stranica 2 od 3");
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("returns focus to this attachment's summary when closing from the keyboard", async () => {
    const { toggle, details } = await mountAttached(async () => pdf);
    const other = document.createElement("details");
    other.append(document.createElement("summary"));
    details.before(other);
    await toggle(true);
    const close = button("Zatvori PDF");
    close.focus();
    expect(document.activeElement).toBe(close);
    await click(close);
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(details.querySelector("summary"));
  });

  it("closes a pending document if the reader collapses while opening", async () => {
    let finish!: (value: typeof pdf) => void;
    const { toggle } = await mountAttached(() => new Promise((resolve) => { finish = resolve; }));
    await toggle(true);
    await toggle(false);
    await act(async () => finish(pdf));
    expect(pdf.close).toHaveBeenCalledTimes(1);
    expect(pdf.page).not.toHaveBeenCalled();
  });

  it("resets on a different file of the same name or a change of source", async () => {
    const open = vi.fn(async () => pdf);
    const { file, render, toggle, details } = await mountAttached(open);
    await toggle(true);
    const replacement = attachment();
    await render(replacement);
    expect(details.open).toBe(false);
    expect(pdf.close).toHaveBeenCalledTimes(1);
    await toggle(true);
    await render(replacement, { ...SOURCE, id: "another" });
    await render(replacement);
    expect(details.open).toBe(false);
    await render(file);
    expect(details.open).toBe(false);
    expect(pdf.close).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenCalledTimes(2);
  });
});

describe("PdfReaderHost", () => {
  it("says honestly when the work has no notebook", async () => {
    await mount({ supported: false });
    expect(host!.textContent).toContain("još ne podržava");
  });

  it("refuses a file that is not a PDF and opens nothing", async () => {
    const open = vi.fn();
    await mount({ open: open as never });
    await openFile("image/png", "a.png");
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("PDF datoteku");
    expect(open).not.toHaveBeenCalled();
  });

  it("shows a message when the PDF cannot be read", async () => {
    await mount({ open: async () => { throw new Error("bad"); } });
    await openFile();
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("ne može otvoriti");
  });

  // The reader picks the words first and writes the note after, and the click into the note drops the selection.
  it("saves the words picked before the note was written", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    await mount();
    await openFile();
    select("Vlast je narodna.");
    await act(async () => { document.dispatchEvent(new Event("selectionchange")); });
    await act(async () => { window.getSelection()!.removeAllRanges(); document.dispatchEvent(new Event("selectionchange")); });
    expect(host!.textContent).toContain("Označeno: Vlast je narodna.");
    await click(button("Spremi u bilježnicu"));
    await act(async () => {});
    expect(create).toHaveBeenCalledWith("d1", SOURCE.id, { quote: "Vlast je narodna.", page: "1", note: null });
    expect(host!.textContent).not.toContain("Označeno:");
  });

  it("forgets the picked words after a click elsewhere on the page, or a page turn", async () => {
    await mount();
    await openFile();
    const pick = async () => { select("Vlast je narodna."); await act(async () => { document.dispatchEvent(new Event("selectionchange")); }); };
    await pick();
    await act(async () => {
      window.getSelection()!.collapse(host!.querySelector("[data-testid=pdf-text-layer] span")!, 0);
      document.dispatchEvent(new Event("selectionchange"));
    });
    expect(host!.textContent).not.toContain("Označeno:");
    await pick();
    await click(host!.querySelector('[aria-label="Sljedeća stranica"]')!);
    window.getSelection()!.removeAllRanges();
    await click(button("Spremi u bilježnicu"));
    expect(create).not.toHaveBeenCalled();
  });

  it("saves the selected text with its page to the notebook", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    await mount();
    await openFile();
    select("Vlast je\nnarodna.");
    await click(button("Spremi u bilježnicu"));
    expect(create).toHaveBeenCalledWith("d1", SOURCE.id, { quote: "Vlast je narodna.", page: "1", note: null });
    expect(host!.textContent).toContain("spremljen na poslužitelju");
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("keeps the word boundary between two text runs of a selection", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    const split = [
      { str: "Vlast je", x: 20, y: 40, width: 80, height: 20 },
      { str: "narodna.", x: 110, y: 40, width: 80, height: 20 },
    ];
    await mount({ open: async () => ({ ...pdf, page: vi.fn(async () => ({ picture: { width: 400, height: 600, draw: vi.fn() }, runs: split })) }) });
    await openFile();
    const layerEl = host!.querySelector("[data-testid=pdf-text-layer]")!;
    const range = document.createRange();
    range.selectNodeContents(layerEl);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    await click(button("Spremi u bilježnicu"));
    expect(create).toHaveBeenCalledWith("d1", SOURCE.id, { quote: "Vlast je narodna.", page: "1", note: null });
  });

  // Chromium leaves the space out of `Selection.toString()` between two absolutely placed
  // spans; jsdom does not, so the browser's answer is given here.
  it("colours a quote dragged across two lines although the browser drops the space", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    const lines = [
      { str: "Vlast je", x: 20, y: 40, width: 80, height: 20 },
      { str: "narodna.", x: 20, y: 70, width: 80, height: 20 },
    ];
    await mount({ open: async () => ({ ...pdf, page: vi.fn(async () => ({ picture: { width: 400, height: 600, draw: vi.fn() }, runs: lines })) }) });
    await openFile();
    const layerEl = host!.querySelector("[data-testid=pdf-text-layer]")!;
    const range = document.createRange();
    range.selectNodeContents(layerEl);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const chromium = vi.spyOn(Selection.prototype, "toString").mockReturnValue("Vlast jenarodna.");
    await click(button("Spremi u bilježnicu"));
    chromium.mockRestore();
    expect(addMark).toHaveBeenCalledWith("d1", SOURCE.id,
      { page: 1, quote: "Vlast je narodna.", textStart: 0, textEnd: 17, note: null });
    expect([...host!.querySelectorAll("mark")].map((m) => m.textContent).join("")).toContain("narodna.");
  });

  it("keeps a word split over two touching text runs together", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    const split = [
      { str: "Vlast je narod", x: 20, y: 40, width: 100, height: 20 },
      { str: "na.", x: 120, y: 40, width: 30, height: 20 },
    ];
    await mount({ open: async () => ({ ...pdf, page: vi.fn(async () => ({ picture: { width: 400, height: 600, draw: vi.fn() }, runs: split })) }) });
    await openFile();
    const layerEl = host!.querySelector("[data-testid=pdf-text-layer]")!;
    const range = document.createRange();
    range.selectNodeContents(layerEl);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    await click(button("Spremi u bilježnicu"));
    expect(create).toHaveBeenCalledWith("d1", SOURCE.id, { quote: "Vlast je narodna.", page: "1", note: null });
  });

  it("saves and inserts the quote with the page into the text", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    insertion.mockReturnValue({ tr: true });
    await mount();
    await openFile();
    select("Vlast je narodna.");
    await click(button("Spremi i umetni kao citat"));
    expect(insertion).toHaveBeenCalledWith(editor.state, expect.objectContaining({ page: "1", source: SOURCE }));
    expect(dispatch).toHaveBeenCalledWith({ tr: true });
    expect(host!.textContent).toContain("umetnut u tekst");
  });

  it("does not claim an insertion that did not happen", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "q", page: "1", note: null } });
    insertion.mockReturnValue(null);
    await mount();
    await openFile();
    select("Vlast je narodna.");
    await click(button("Spremi i umetni kao citat"));
    expect(dispatch).not.toHaveBeenCalled();
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("nije umetnut");
  });

  it("saves nothing without a selection", async () => {
    await mount();
    await openFile();
    window.getSelection()!.removeAllRanges();
    await click(button("Spremi u bilježnicu"));
    expect(create).not.toHaveBeenCalled();
    expect(host!.textContent).toContain("Označite tekst");
  });

  it("does not save text selected outside the page", async () => {
    await mount();
    await openFile();
    const outside = document.createElement("p");
    outside.textContent = "Tekst izvan stranice";
    document.body.append(outside);
    const range = document.createRange();
    range.selectNodeContents(outside);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    await click(button("Spremi u bilježnicu"));
    outside.remove();
    expect(create).not.toHaveBeenCalled();
  });

  it("reports a server refusal instead of success", async () => {
    create.mockResolvedValue({ kind: "unavailable" });
    await mount();
    await openFile();
    select("Vlast je narodna.");
    await click(button("Spremi u bilježnicu"));
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("nije spremljen");
    expect(host!.textContent).not.toContain("Citat sa stranicom je spremljen");
  });

  it("offers the check of quotes without a page and blocks insertion", async () => {
    await mount();
    await openFile();
    const page = host!.querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])");
    const citePage = [...page].find((i) => i.value === "1" && i.maxLength === 80)!;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(citePage, "");
      citePage.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host!.textContent).toContain("bez stranice");
    expect(button("Spremi i umetni kao citat").disabled).toBe(true);
    await click(button("Otvori provjere"));
    expect(panel).toHaveBeenCalledWith("review");
  });

  it("closes the PDF it opened when the reader goes away", async () => {
    await mount();
    await openFile();
    await click(button("Zatvori PDF"));
    expect(pdf.close).toHaveBeenCalled();
  });

  it("does not save text selected from the layer into other content", async () => {
    await mount();
    await openFile();
    const layerEl = host!.querySelector("[data-testid=pdf-text-layer]")!;
    const outside = document.createElement("p");
    outside.textContent = "Tekst izvan stranice";
    host!.append(outside);
    const range = document.createRange();
    range.setStart(layerEl.querySelector("span")!.firstChild!, 0);
    range.setEnd(outside.firstChild!, 5);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    await click(button("Spremi u bilježnicu"));
    expect(create).not.toHaveBeenCalled();
  });

  it("disables saving while the page that was asked for is not the one shown", async () => {
    let release: (v: unknown) => void = () => undefined;
    await mount();
    await openFile();
    pdf.page.mockImplementationOnce(() => new Promise((r) => { release = r; }) as never);
    await click(button("›"));
    expect(host!.querySelector("[data-testid=pdf-text-layer]")).toBeNull();
    expect(button("Spremi u bilježnicu").disabled).toBe(true);
    await act(async () => { release({ picture: { width: 400, height: 600, draw: vi.fn() }, runs }); await Promise.resolve(); });
    expect(button("Spremi u bilježnicu").disabled).toBe(false);
  });

  it("closes a PDF whose opening finished after a newer pick", async () => {
    const first = { ...pdf, close: vi.fn(async () => undefined) };
    const second = { ...pdf, close: vi.fn(async () => undefined) };
    let done: (v: typeof first) => void = () => undefined;
    const open = vi.fn().mockImplementationOnce(() => new Promise((r) => { done = r; })).mockResolvedValueOnce(second);
    await mount({ open: open as never });
    await openFile();
    await openFile();
    await act(async () => { done(first); await Promise.resolve(); });
    expect(first.close).toHaveBeenCalled();
    expect(second.close).not.toHaveBeenCalled();
  });

  const typePage = async (value: string) => {
    const input = [...host!.querySelectorAll<HTMLInputElement>("input")].find((i) => i.type !== "file" && i.inputMode === "numeric")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve();
    });
  };

  it("keeps the rendered page when a typed page number resolves to the page already shown", async () => {
    await mount();
    await openFile();
    await typePage("0");
    expect(host!.querySelector("[data-testid=pdf-text-layer]")).not.toBeNull();
    expect(button("Spremi u bilježnicu").disabled).toBe(false);
    await click(button("›"));
    await click(button("›"));
    await typePage("99");
    expect(host!.querySelector("[data-testid=pdf-text-layer]")).not.toBeNull();
    expect(button("Spremi u bilježnicu").disabled).toBe(false);
  });

  it("keeps the page of a one-page PDF whatever number is typed", async () => {
    const one = { ...pdf, count: 1, close: vi.fn(async () => undefined) };
    await mount({ open: (async () => one) as never });
    await openFile();
    await typePage("5");
    expect(host!.querySelector("[data-testid=pdf-text-layer]")).not.toBeNull();
    await typePage("0");
    expect(host!.querySelector("[data-testid=pdf-text-layer]")).not.toBeNull();
  });

  it("does not show a PDF closed while the previous one was still closing", async () => {
    const waiting: Array<() => void> = [];
    const finish = () => waiting.splice(0).forEach((r) => r());
    const slow = { ...pdf, close: vi.fn(() => new Promise<void>((r) => { waiting.push(r); })) };
    const fresh = { ...pdf, close: vi.fn(async () => undefined) };
    const open = vi.fn().mockResolvedValueOnce(slow).mockResolvedValueOnce(fresh);
    await mount({ open: open as never });
    await openFile();
    await openFile(); // opens `fresh`; closing `slow` waits
    await click(button("Zatvori PDF"));
    await act(async () => { finish(); await Promise.resolve(); });
    expect(fresh.close).toHaveBeenCalled();
    expect(host!.querySelector("[data-testid=pdf-text-layer]")).toBeNull();
  });

  it("stretches each text run to the width the PDF gives it", async () => {
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 50 });
    try {
      await mount();
      await openFile();
      const span = host!.querySelector<HTMLElement>("[data-testid=pdf-text-layer] span")!;
      expect(span.style.transform).toBe("scaleX(2)"); // 200 px of run at scale 2 is 100 css px; text measured 50
    } finally {
      delete (HTMLElement.prototype as { offsetWidth?: number }).offsetWidth;
    }
  });
});

describe("marks on the PDF page", () => {
  const stored = { id: "m9", paragraph: null, page: 1, quote: "narodna", textStart: 9, textEnd: 16, note: "Ogledna bilješka" };
  const coloured = () => [...host!.querySelectorAll("mark")].map((m) => m.textContent);

  it("shows the stored mark again when the PDF is opened, and removes it on request", async () => {
    readMarks.mockResolvedValueOnce([stored, { ...stored, id: "other-page", page: 2 }]);
    await mount();
    await openFile();
    expect(readMarks).toHaveBeenCalledWith("d1", SOURCE.id);
    expect(coloured()).toEqual(["narodna"]);
    expect(host!.querySelectorAll("li")).toHaveLength(1);
    expect(host!.querySelector("li")!.textContent).toContain("Ogledna bilješka");
    await click(button("Ukloni isticanje"));
    expect(removeMark).toHaveBeenCalledWith("d1", SOURCE.id, "m9");
    expect(coloured()).toEqual([]);
  });

  it("stores the place and the note of a saved quote, and colours it", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    await mount();
    await openFile();
    select("Vlast je narodna.");
    await click(button("Spremi u bilježnicu"));
    expect(addMark).toHaveBeenCalledWith("d1", SOURCE.id,
      { page: 1, quote: "Vlast je narodna.", textStart: 0, textEnd: 17, note: null });
    expect(coloured()).toEqual(["Vlast je narodna."]);
  });

  it("says when the quote is kept but the mark is not, and when the marks cannot be read", async () => {
    create.mockResolvedValue({ kind: "ok", note: { id: "n1", quote: "Vlast je narodna.", page: "1", note: null } });
    readMarks.mockResolvedValueOnce(null);
    addMark.mockResolvedValueOnce(null);
    await mount();
    await openFile();
    expect(host!.textContent).toContain("ne mogu prikazati");
    select("Vlast je narodna.");
    await click(button("Spremi u bilježnicu"));
    expect(host!.querySelector("[role=alert]")?.textContent).toContain("nije istaknut");
  });
});
