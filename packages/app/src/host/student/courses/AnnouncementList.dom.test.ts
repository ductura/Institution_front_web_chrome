// @vitest-environment jsdom
// NF-N-OBJAVA-WEB: the student's announcements of a course: newest first as given, older pages on request without a
// repeat, a failed read says "unavailable" (never "none"), and no colour, ranking or figure about time. Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AnnouncementList, type AnnouncementsReader } from "./AnnouncementList";
import { announcementOf, type AnnouncementsRead } from "./announcements";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
const row = (n: number, extra: object = {}) => announcementOf({
  announcementId: `8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0f${String(n).padStart(2, "0")}`, groupId: null, title: `Naslov ${n}`, body: `Tekst ${n}.\nDrugi redak.`,
  authorId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e20", correctsId: null, createdAt: "2026-12-01T09:00:00.000Z", ...extra,
})!;
const ready = (items: ReturnType<typeof row>[], nextBefore: string | null = null): AnnouncementsRead => ({ kind: "ready", page: { announcements: items, nextBefore } });

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

async function mount(answers: AnnouncementsRead[], props: Partial<Parameters<typeof AnnouncementList>[0]> = {}) {
  const queue = [...answers];
  const read = vi.fn(async () => (queue.length > 1 ? queue.shift()! : queue[0]!)) as unknown as AnnouncementsReader;
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(AnnouncementList, { role: "student", courseId: COURSE, read, ...props })); });
  return { host, read: read as unknown as ReturnType<typeof vi.fn> };
}
const violations = async (host: HTMLElement) => (await axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);
const more = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Prikaži starije")) as HTMLButtonElement | undefined;

describe("AnnouncementList (student)", () => {
  it("shows the announcements in the order the server gave, with the target and the time, and passes axe", async () => {
    const { host, read } = await mount([ready([row(2), row(1, { groupId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e11" })])]);
    expect(read).toHaveBeenCalledWith("student", COURSE);
    expect([...host.querySelectorAll('[data-testid="objava"] h3')].map((e) => e.textContent)).toEqual(["Naslov 2", "Naslov 1"]);
    const first = host.querySelector('[data-testid="objava"]')!;
    expect(first.textContent).toContain("Cijeli kolegij");
    expect(first.textContent).toContain("Objavljeno");
    expect(first.textContent).toContain("Drugi redak.");
    expect(host.textContent).toContain("Za jednu grupu");
    expect(host.querySelector("[style*='color']")).toBeNull();
    expect(await violations(host)).toEqual([]);
  });

  it("says there is none only when the read succeeded and the page is empty", async () => {
    const { host } = await mount([ready([])]);
    expect(host.textContent).toContain("Nastavnik za ovaj kolegij još nije objavio obavijest.");
    expect(host.querySelector('[data-testid="objava"]')).toBeNull();
  });

  it("a failed read is unavailable with a retry, not an empty list; retry reads again", async () => {
    const { host, read } = await mount([{ kind: "unavailable" }, ready([row(1)])]);
    expect(host.textContent).toContain("trenutačno nisu dostupne. To ne znači da ih nema.");
    expect(host.textContent).not.toContain("još nije objavio");
    await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno")!.click());
    expect(read).toHaveBeenCalledTimes(2);
    expect(host.querySelectorAll('[data-testid="objava"]')).toHaveLength(1);
  });

  it("signed out and denied are said in words, and signed out calls back", async () => {
    const onSignedOut = vi.fn();
    const out = await mount([{ kind: "signedOut" }], { onSignedOut });
    expect(out.host.textContent).toContain("Prijava je istekla.");
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const denied = await mount([{ kind: "denied" }]);
    expect(denied.host.textContent).toContain("nisu vam dostupne");
  });

  it("loads the older page on request, once, and never shows an announcement twice", async () => {
    const NEXT = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0f99";
    const { host, read } = await mount([ready([row(2), row(1)], NEXT), ready([row(1), row(0)], null)]);
    expect(more(host)).toBeDefined();
    await act(async () => more(host)!.click());
    expect(read).toHaveBeenLastCalledWith("student", COURSE, NEXT);
    expect([...host.querySelectorAll('[data-testid="objava"] h3')].map((e) => e.textContent)).toEqual(["Naslov 2", "Naslov 1", "Naslov 0"]);
    expect(more(host)).toBeUndefined();
  });

  it("a failed older page keeps what is shown and says so", async () => {
    const NEXT = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0f99";
    const { host } = await mount([ready([row(1)], NEXT), { kind: "unavailable" }]);
    await act(async () => more(host)!.click());
    expect(host.querySelectorAll('[data-testid="objava"]')).toHaveLength(1);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("trenutačno nisu dostupne");
    // One action, in the same row as the sentence.
    expect(host.querySelector('[role="alert"]')?.parentElement?.contains(more(host)!)).toBe(true);
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent?.startsWith("Prikaži starije"))).toHaveLength(1);
  });

  it("reads again when the parent's version changes", async () => {
    const queue = [ready([row(1)]), ready([row(2), row(1)])];
    const read = vi.fn(async () => queue.shift() ?? queue[0]!) as unknown as AnnouncementsReader;
    const host = document.createElement("main");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(AnnouncementList, { role: "teacher", courseId: COURSE, read, version: 0 })); });
    await act(async () => { root?.render(h(AnnouncementList, { role: "teacher", courseId: COURSE, read, version: 1 })); });
    expect(host.querySelectorAll('[data-testid="objava"]')).toHaveLength(2);
  });
});

describe("student announcement links", () => {
  const cursor = row(3).announcementId;
  afterEach(() => window.history.replaceState(null, "", "/"));
  it("finds an older announcement and stops paging as soon as the heading is focused", async () => {
    window.history.replaceState(null, "", "#objava-" + row(1).announcementId);
    const { read, host } = await mount([ready([row(3)], cursor), ready([row(1)], row(1).announcementId)]);
    expect(read).toHaveBeenCalledTimes(2);
    expect(document.activeElement?.textContent).toBe("Naslov 1");
    expect(more(host)).toBeDefined();
    await act(async () => {
      window.history.replaceState(null, "", "#objava-" + row(3).announcementId);
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(document.activeElement?.textContent).toBe("Naslov 3");
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("keeps the existing items on error and retries only on request", async () => {
    window.history.replaceState(null, "", "#objava-" + row(1).announcementId);
    const { host, read } = await mount([ready([row(3)], cursor), { kind: "unavailable" }, ready([row(1)])]);
    expect(read).toHaveBeenCalledTimes(2);
    expect(host.querySelector("h3")?.textContent).toBe("Naslov 3");
    await act(async () => more(host)!.click());
    expect(document.activeElement?.textContent).toBe("Naslov 1");
  });
  it("stops a cursor loop and describes a missing post", async () => {
    window.history.replaceState(null, "", "#objava-" + row(1).announcementId);
    const { read } = await mount([ready([row(3)], cursor), ready([], cursor)]);
    expect(read).toHaveBeenCalledTimes(2);
    expect(document.activeElement?.textContent).toContain("Tražena obavijest");
  });
});
