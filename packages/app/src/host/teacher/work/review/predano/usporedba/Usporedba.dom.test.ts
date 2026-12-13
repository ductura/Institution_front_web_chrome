// @vitest-environment jsdom
// P3 comparison: chapters, word diff, "Samo razlike", empty state and the "Od zadnjeg pregleda" dialog. Fake data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { N11Port } from "../../../../n11/model";
import { Usporedba } from "./index";
import { usporedbaMessages as text } from "./messages.hr";
import { changedCount, sections } from "./model";

vi.mock("@/client/api", async (original) => ({ ...(await original<Record<string, unknown>>()), goToSignIn: () => {} }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const sub = (revision: number) => ({ kind: "submission" as const, revision, savedMinute: "2026-11-05T20:14:00.000Z" });
const blocks = [
  { kind: "heading" as const, change: "unchanged" as const, text: "Uvod" },
  { kind: "paragraph" as const, change: "unchanged" as const, text: "Isti odlomak." },
  { kind: "paragraph" as const, change: "removed" as const, text: "Stari tekst rada." },
  { kind: "paragraph" as const, change: "added" as const, text: "Novi tekst rada." },
];
const port = (versions = [sub(1), sub(2)]): N11Port => ({
  versions: async () => ({ kind: "ready", versions }),
  compare: async () => ({ kind: "ready", blocks }),
});

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

async function show(p: N11Port, extra: Record<string, unknown> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(Usporedba, { port: p, documentId: "d", workHref: "/rad", replayHref: "/rep", signInHref: "/s", ...extra })); });
  for (let i = 0; i < 3; i++) await act(async () => {});
}
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label)) ?? null;

describe("model", () => {
  it("groups by heading and counts the changed paragraph once", () => {
    const list = sections(blocks);
    expect(list.map((s) => s.title)).toEqual(["Uvod"]);
    expect(changedCount(list)).toBe(1);
  });
});

describe("P3 Usporedba", () => {
  it("shows the pair, the legend, the changed paragraph word by word and the count", async () => {
    await show(port());
    expect(host!.textContent).toContain(text.title);
    expect(host!.textContent).toContain(text.pair(1, 2));
    expect(host!.textContent).toContain(text.changedParagraphs(1));
    expect(host!.querySelectorAll("ins").length).toBeGreaterThan(0);
    expect(host!.querySelectorAll("del").length).toBeGreaterThan(0);
    expect(host!.textContent).not.toContain("·");
  });

  it("'Samo razlike' hides the unchanged paragraph", async () => {
    await show(port());
    expect(host!.textContent).toContain("Isti odlomak.");
    await act(async () => { button(text.onlyDifferences)!.click(); });
    expect(host!.textContent).not.toContain("Isti odlomak.");
  });

  it("offers the replay when only one version was submitted", async () => {
    await show(port([sub(1)]));
    expect(host!.textContent).toContain(text.empty);
    expect(host!.querySelector(`a[href="/rep"]`)).not.toBeNull();
  });

  it("opens 'Od zadnjeg pregleda' and hides 'Označi pregledanim' without a server write", async () => {
    await show(port());
    await act(async () => { button(text.updatesTitle)!.click(); });
    await act(async () => {});
    expect(document.body.textContent).toContain(text.step(1, 1));
    expect(document.body.textContent).toContain(text.updatesBaselineNone);
    expect(button(text.markReviewed)).toBeNull();
  });

  it("starts from the revision a link asked for and uses a known baseline", async () => {
    const compare = vi.fn(async () => ({ kind: "ready" as const, blocks }));
    await show({ ...port([sub(1), sub(2), sub(3)]), compare }, { initialFrom: 1, baseline: 2 });
    expect(compare).toHaveBeenCalledWith("d", 1, 3);
    await act(async () => { button(text.updatesTitle)!.click(); });
    await act(async () => {});
    expect(compare).toHaveBeenCalledWith("d", 2, 3);
    expect(document.body.textContent).toContain(text.updatesBaselineKnown);
  });

  it("marks as reviewed through the given write", async () => {
    const mark = vi.fn(async (_r: number) => true);
    await show(port(), { onMarkReviewed: mark });
    await act(async () => { button(text.updatesTitle)!.click(); });
    await act(async () => {});
    await act(async () => { button(text.markReviewed)!.click(); });
    expect(mark).toHaveBeenCalledWith(2);
    expect(document.body.textContent).toContain(text.markedReviewed);
  });
});
