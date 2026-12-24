// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import type { VersionText } from "../../student/time-machine/model";
import { compareWithCurrent, onlyChangedParts } from "./compare-current";
import { workHistoryHr as t } from "./messages.hr";
import { WorkHistoryDialog } from "./WorkHistoryDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const roots: Root[] = [];
afterEach(() => {
  act(() => { roots.splice(0).forEach((root) => root.unmount()); });
  document.body.replaceChildren();
});
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const p = (text: string) => ({ kind: "paragraph" as const, text });

describe("compareWithCurrent", () => {
  it("keeps equal blocks, marks changed words and whole added or removed blocks", () => {
    const result = compareWithCurrent([p("Isti odlomak."), p("Stari tekst ovdje."), p("Nestaje.")], [p("Isti odlomak."), p("Novi tekst ovdje.")]);
    expect(result.changed).toBe(true);
    const kinds = (kind: string) => result.parts.filter((x) => x.kind === kind).map((x) => x.text);
    expect(kinds("removed")).toEqual(["Stari", "Nestaje."]);
    expect(kinds("added")).toEqual(["Novi"]);
    expect(kinds("same")).toContain("Isti odlomak.");
  });

  // R4-USPOREDBA-PAR
  const lines = (result: ReturnType<typeof compareWithCurrent>) =>
    result.blocks.map((b) => b.parts.map((x) => (x.kind === "same" ? x.text : `${x.kind === "added" ? "+" : "-"}[${x.text}]`)).join(""));

  it("shows a deleted paragraph as deleted and the reworded one after it by its words", () => {
    const result = compareWithCurrent(
      [p("Uvod."), p("Mreža ima tri razine."), p("Sudionici su birani slučajno iz popisa.")],
      [p("Uvod."), p("Sudionici su birani slučajno iz javnog popisa.")],
    );
    expect(lines(result)).toEqual(["Uvod.", "-[Mreža ima tri razine.]", "Sudionici su birani slučajno iz +[javnog] popisa."]);
  });

  it("shows a new paragraph before a reworded one as new", () => {
    const result = compareWithCurrent([p("Sudionici su birani slučajno iz popisa.")], [p("Mreža ima tri razine."), p("Sudionici su birani slučajno iz javnog popisa.")]);
    expect(lines(result)).toEqual(["+[Mreža ima tri razine.]", "Sudionici su birani slučajno iz +[javnog] popisa."]);
  });

  it("does not mix the words of unrelated paragraphs", () => {
    expect(lines(compareWithCurrent([p("Mreža ima tri razine."), p("Uzorak je malen.")], [p("Zaključak dolazi zadnji.")])))
      .toEqual(["-[Mreža ima tri razine.]", "-[Uzorak je malen.]", "+[Zaključak dolazi zadnji.]"]);
  });

  it("reports no change for equal texts", () => {
    expect(compareWithCurrent([p("Jedan.")], [p("Jedan.")]).changed).toBe(false);
  });
});

describe("WorkHistoryDialog, comparison with the current text", () => {
  const mount = async (readCurrent?: () => VersionText) => {
    const el = document.createElement("div");
    document.body.append(el);
    const root = createRoot(el);
    roots.push(root);
    await act(async () => {
      root.render(createElement(WorkHistoryDialog, { open: true, onClose: () => undefined, documentId: "dok-1", port: fakeTimeMachinePort(),
        onCompare: () => undefined, replayHref: "/r", ...(readCurrent ? { readCurrent } : {}) }));
    });
    await settle();
    return el;
  };
  const buttons = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>("[data-work-history] li button")];

  it("opens the version text, not a comparison, without a current text", async () => {
    const el = await mount();
    await act(async () => { buttons(el)[0]!.click(); });
    await settle();
    expect(el.querySelector("[data-version-text]")).not.toBeNull();
    expect(el.querySelector("[data-current-comparison]")).toBeNull();
  });

  it("offers it per version and shows the difference to the current text, then goes back", async () => {
    const el = await mount(() => ({ kind: "ready", blocks: [{ kind: "heading", text: "Uvod", level: 1 }, p("Ogledni odlomak novog teksta.")] }));
    expect(buttons(el)).toHaveLength(3);
    await act(async () => { buttons(el)[1]!.click(); });
    await settle();
    expect(el.querySelector("article")?.getAttribute("aria-label")).toBe(t.compareCurrentTitle("Verzija 3"));
    const shown = el.querySelector("[data-current-comparison='3']")!;
    expect(shown.querySelector("del")?.textContent).toContain("verzije");
    expect(shown.textContent).toContain("novog");
    const back = [...el.querySelectorAll("button")].find((b) => b.textContent === t.back)!;
    await act(async () => { back.click(); });
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.title);
  });

  it("says when the version equals the current text", async () => {
    const el = await mount(() => ({ kind: "ready", blocks: [{ kind: "heading", text: "Uvod", level: 1 }, p("Ogledni odlomak verzije 3.")] }));
    await act(async () => { buttons(el)[1]!.click(); });
    await settle();
    expect(el.textContent).toContain(t.compareCurrentNoChanges);
  });

  it("'Samo promijenjeno' hides unchanged paragraphs behind a count; off, nothing changes", async () => {
    const el = await mount(() => ({ kind: "ready", blocks: [{ kind: "heading", text: "Uvod", level: 1 }, p("Ogledni odlomak novog teksta.")] }));
    await act(async () => { buttons(el)[1]!.click(); });
    await settle();
    const shown = el.querySelector("[data-current-comparison='3']")!;
    const box = shown.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    expect(box.checked).toBe(false);
    const before = shown.innerHTML;
    await act(async () => { box.click(); });
    await act(async () => { box.click(); });
    expect(shown.innerHTML).toBe(before);
  });
});

describe("onlyChangedParts", () => {
  const sample = compareWithCurrent([p("Isti odlomak."), p("Drugi isti."), p("Stari tekst ovdje."), p("Treći isti.")],
    [p("Isti odlomak."), p("Drugi isti."), p("Novi tekst ovdje."), p("Treći isti.")]);
  it("returns the parts untouched when off", () => {
    expect(onlyChangedParts(sample, false)).toBe(sample.parts);
  });
  it("replaces each run of unchanged blocks with a count and keeps removed and added", () => {
    const parts = onlyChangedParts(sample, true);
    const text = parts.map((x) => x.text).join("");
    expect(text).toContain("2 nepromijenjena odlomka");
    expect(text).toContain("1 nepromijenjeni odlomak");
    expect(text).not.toContain("Isti odlomak.");
    expect(parts.some((x) => x.kind === "removed" && x.text.includes("Stari"))).toBe(true);
    expect(parts.some((x) => x.kind === "added" && x.text.includes("Novi"))).toBe(true);
  });
});
