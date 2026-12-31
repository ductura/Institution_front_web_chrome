import katex from "katex";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Every test starts without the library: the setup file loaded it into the modules this resets.
const fresh = async () => {
  vi.resetModules();
  return {
    store: await import("./katex.ts"),
    render: await import("./render.ts"),
    errors: await import("./tex-errors.ts"),
    prepare: await import("../../../../../../src/components/editor/document-prepare.ts"),
  };
};
const library = async () => ({ default: katex });
const work = { schemaVersion: 4, content: [{ type: "formula", tex: "x^2" }] };

describe("KaTeX on demand", () => {
  beforeEach(() => { vi.useRealTimers(); });

  it("draws nothing and reports no TeX problem before the library is there", async () => {
    const { store, render, errors } = await fresh();
    expect(store.katexNow()).toBeNull();
    expect(render.renderTex("x^2", false)).toEqual({ html: "", ok: false });
    expect(errors.texProblem("\\nope", false)).toBeNull();
  });

  it("tells listeners when the library arrives, and draws from then on", async () => {
    const { store, render } = await fresh();
    const heard = vi.fn(() => store.katexState());
    store.onKatex(heard);
    await expect(store.loadKatex(library)).resolves.toBe(true);
    expect(heard.mock.results.at(-1)?.value).toBe("ready");
    expect(render.renderTex("x^2", false).ok).toBe(true);
  });

  it("reports a failed load and tries again on the next request", async () => {
    const { store, render } = await fresh();
    await expect(store.loadKatex(() => Promise.reject(new Error("offline")))).resolves.toBe(false);
    expect(store.katexState()).toBe("failed");
    // A drawing does not retry by itself, or a repaint on failure would loop.
    expect(render.renderTex("x^2", false).ok).toBe(false);
    expect(store.katexState()).toBe("failed");
    await expect(store.loadKatex(library)).resolves.toBe(true);
  });

  it("holds a stored work with formulas until the library is there", async () => {
    const { store, prepare } = await fresh();
    expect(prepare.prepareDocument({ content: [{ type: "paragraph" }] })).toBeNull();
    const waiting = prepare.prepareDocument(work);
    expect(waiting).not.toBeNull();
    await waiting;
    expect(store.katexNow()).not.toBeNull();
    expect(prepare.prepareDocument(work)).toBeNull();
  });

  it("finds block and inline formulas, not the word in the text", async () => {
    const { store } = await fresh();
    expect(store.hasFormulas(work)).toBe(true);
    expect(store.hasFormulas({ content: [{ type: "inlineFormula", tex: "a" }] })).toBe(true);
    expect(store.hasFormulas({ content: [{ type: "text", text: "a \"formula\" in prose" }] })).toBe(false);
  });
});

describe("opening limit", () => {
  it("lets the work open when the library never answers", async () => {
    const { prepare } = await fresh();
    vi.useFakeTimers();
    prepare.registerDocumentPreparer(() => new Promise(() => {}));
    let open = false;
    void prepare.prepareDocument({})?.then(() => { open = true; });
    await vi.advanceTimersByTimeAsync(prepare.PREPARE_LIMIT_MS);
    expect(open).toBe(true);
    vi.useRealTimers();
  });
});
