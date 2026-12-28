// @vitest-environment jsdom
// WEB-V20-POSTAVKE-DIJALOG: the way in from the real student toolbar (not the source text), the saved settings put on <html>
// when the toolbar is drawn, and the speed of the dialog reaching the reader. Invented text; fake speechSynthesis.
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditor: () => null,
  useLocalEditorIfAny: () => null,
  useLocalIsolatedEditIfAny: () => null,
}));

import { createEditorReading } from "../read-aloud/ReadAloudHost";
import type { ReadAloudHost } from "../read-aloud/support";
import { readingModeHr } from "../reading-mode/messages.hr";
import { StudentToolbar } from "../toolbar/StudentToolbar";
import { readingSettingsHr as t } from "./messages.hr";
import { READ_ALOUD_RATE_KEY, resetReadAloudRateNow, setReadAloudRate } from "./rate-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  document.body.innerHTML = "";
  // No server here: every request fails at once, and its method is kept.
  requests.length = 0;
  vi.stubGlobal("fetch", async (_url: unknown, init?: { method?: string }) => {
    requests.push(init?.method ?? "GET");
    throw new Error("offline");
  });
});

// A toolbar left mounted keeps saving the personal settings, and a save that ends after jsdom is gone makes
// react-dom throw "window is not defined". So every root is removed and what is on its way ends here.
const roots: Root[] = [];
const requests: string[] = [];
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
const draw = (toolbar: typeof StudentToolbar) => {
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  roots.push(root);
  act(() => { root.render(createElement(toolbar, { workPartsKey: "k" })); });
};

afterEach(async () => {
  act(() => { for (const root of roots.splice(0)) root.unmount(); });
  await settle();
  vi.unstubAllGlobals();
});

const click = (el: Element | undefined) => { if (!el) throw new Error("missing element"); act(() => { (el as HTMLElement).click(); }); };
const byText = (text: string, sel = "button, [role=menuitem]") => [...document.querySelectorAll(sel)].find((e) => e.textContent?.trim().startsWith(text));

describe("reading settings in the student toolbar", () => {
  it("is reached from the Prikaz menu of the real toolbar and opens the dialog", () => {
    draw(StudentToolbar);
    expect(document.querySelector("dialog[open]")).toBeNull();
    click(byText("Prikaz", "button"));
    click(byText(t.menu, "[role=menuitem], [role=menu] button, li, button"));
    const dialog = document.querySelector("dialog[open]");
    expect(dialog?.textContent).toContain(t.own);
    expect([...(dialog?.querySelectorAll("label > span") ?? [])].map((s) => s.textContent)).toContain(t.rate.label);

    const spacing = [...dialog!.querySelectorAll("label")].find(label => label.querySelector("span")?.textContent === readingModeHr.letterSpacing.label);
    const select = spacing?.querySelector("select");
    const help = document.getElementById(select?.getAttribute("aria-describedby") ?? "");
    expect(help?.textContent).toBe(t.letterSpacingHelp);
    expect(dialog!.contains(help)).toBe(true);
    expect([...dialog!.querySelectorAll("select")].filter(el => el.getAttribute("aria-describedby") === help?.id)).toEqual([select]);
  });

  it("puts the saved settings on <html> as soon as the toolbar is drawn (after a refresh)", async () => {
    localStorage.setItem("ductura.reading.v1", JSON.stringify({ font: "dyslexia", width: "narrow" }));
    vi.resetModules();
    const { StudentToolbar: Fresh } = await import("../toolbar/StudentToolbar");
    draw(Fresh);
    expect(document.documentElement.getAttribute("data-reading-font")).toBe("dyslexia");
    expect(document.documentElement.getAttribute("data-reading-width")).toBe("narrow");
  });
});

describe("the speed of the dialog reaches the reader", () => {
  const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*", group: "block" }, text: { group: "inline" } } });
  const make = () => {
    const state = EditorState.create({ doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Ogledna rečenica.")])]) });
    const spoken: { rate: number }[] = [];
    class Utterance { lang = ""; rate = 1; voice = null; onstart = null; onend = null; onerror = null; constructor(public text: string) {} }
    const speech: ReadAloudHost = {
      SpeechSynthesisUtterance: Utterance as never,
      speechSynthesis: { speak: (u) => void spoken.push(u as never), cancel: () => undefined, pause: () => undefined, resume: () => undefined, getVoices: () => [{ lang: "hr-HR", name: "Ogledni", voiceURI: "lokalni", localService: true }] },
    };
    return { reading: createEditorReading({ isDestroyed: false, state, view: { dispatch: () => undefined } } as never, speech), spoken };
  };

  it("speaks at the chosen speed, and at the default once reset", async () => {
    resetReadAloudRateNow();
    setReadAloudRate(1.5);
    const a = make();
    a.reading.read("work");
    expect(a.spoken[0]?.rate).toBe(1.5);
    resetReadAloudRateNow();
    expect(localStorage.getItem(READ_ALOUD_RATE_KEY)).toBeNull();
    const b = make();
    b.reading.read("work");
    expect(b.spoken[0]?.rate).toBe(1);
    // No toolbar of an earlier test is still listening, so nothing is sent to the account.
    await settle();
    expect(requests).toEqual([]);
  });
});
