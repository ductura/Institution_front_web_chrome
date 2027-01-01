// @vitest-environment jsdom
// Uredjivac-paneli: the student's Mentor tab shows one comment whole and the others wait under it. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CommentsPanel } from "./CommentsPanel";
import { FAKE_COMMENTS, fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import type { Comment, Place, Role } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const comments: Comment[] = [0, 1, 2].map((i) => ({ ...FAKE_COMMENTS[0]!, id: `k${i}`, text: `Ogledni komentar ${i}`, resolved: false, replies: [], place: { ...FAKE_COMMENTS[0]!.place, quote: `mjesto ${i}` } }));

describe("one comment at a time", () => {
  let root: Root;
  let host: HTMLElement;
  let jumps: string[];
  beforeEach(() => {
    jumps = []; host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const mount = (role: Role = "student", list = comments) => act(async () => {
    root.render(h(CommentsPanel, { workId: "w", role, port: fakeCommentsPort(list), selection: () => null, docSize: () => 100, onJump: (p: Place) => { jumps.push(p.quote); } }));
  });
  const current = () => host.querySelector<HTMLElement>('[data-view="current"]');
  const click = (el: Element | null | undefined) => act(async () => { (el as HTMLElement).click(); });
  const act1 = (name: string) => current()!.querySelector(`[data-act="${name}"]`);

  it("shows the first open comment and opens a waiting one on a click, with its place and the focus", async () => {
    await mount();
    expect(current()?.dataset.cid).toBe("k0");
    expect(host.querySelectorAll('[data-view="waiting"]')).toHaveLength(2);
    expect(host.querySelector("[data-waiting]")?.textContent).toBe(t.waiting);
    await click([...host.querySelectorAll("[data-card-open]")].find((b) => b.getAttribute("aria-label") === t.openCard("Ogledni komentar 2", t.card.who.teacher)));
    expect(current()?.dataset.cid).toBe("k2");
    expect(jumps).toEqual(["mjesto 2"]);
    expect(document.activeElement).toBe(current());
  });

  it("goes round every open comment with Dalje", async () => {
    await mount();
    const seen = [current()!.dataset.cid];
    for (let i = 0; i < 3; i += 1) { await click(act1("next")); seen.push(current()!.dataset.cid); }
    expect(seen).toEqual(["k0", "k1", "k2", "k0"]);
  });

  it("offers to close the comment only after the student was taken to its place, then shows the next one", async () => {
    await mount();
    expect(current()!.querySelector("[data-main]")?.textContent).toBe(t.rework);
    await click(act1("rework"));
    expect(current()!.querySelector("[data-main]")?.textContent).toBe(t.resolve);
    await click(current()!.querySelector("[data-main]"));
    expect(current()?.dataset.cid).toBe("k1");
  });

  it("follows the foot's arrows after a card was opened, and leaves the focus where it was", async () => {
    await mount();
    await click(act1("next"));
    expect(current()?.dataset.cid).toBe("k1");
    (document.activeElement as HTMLElement).blur();
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === t.nextComment));
    expect(current()?.dataset.cid).toBe("k2");
    expect(jumps.at(-1)).toBe("mjesto 2");
    expect(current()!.contains(document.activeElement)).toBe(false);
  });

  it("keeps every card whole for the other roles", async () => {
    await mount("collaborator");
    expect(host.querySelector("[data-view]")).toBeNull();
    expect(host.querySelector("[data-card-open]")).toBeNull();
  });
});
