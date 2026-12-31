// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationBell, type NotificationArchive } from "./index";
import { labels as baseLabels } from "./notification-labels.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const labels = baseLabels;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
  localStorage.clear();
});

function unmount() {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
}

function mount(extra: { owner?: string; settings?: ReactNode; two?: boolean; archive?: NotificationArchive; archivable?: boolean; canMute?: boolean } = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const first = { id: "a", text: "Novi komentar na radu", when: "3. 11. 2026.", read: false, href: "/student/radni-prostor/a", kind: "comment" as const, canMute: extra.canMute ?? true, ...(extra.archivable === undefined ? {} : { archivable: extra.archivable }) };
  const entries = extra.two === true ? [first, { ...first, id: "b", text: "Drugi komentar", href: "/student/radni-prostor/b" }] : [first];
  act(() => root!.render(
    <NotificationBell entries={entries} unread={entries.length} status="ready" labels={labels} onOpenEntry={() => {}} defaultOpen
      owner={extra.owner} settings={extra.settings} archive={extra.archive} />,
  ));
}

const button = (name: string | RegExp) => {
  const found = [...document.querySelectorAll("button")].find((b) =>
    typeof name === "string" ? b.textContent === name || b.getAttribute("aria-label") === name : name.test(b.textContent ?? ""));
  if (found === undefined) throw new Error(`no button ${String(name)}`);
  return found;
};
const views = () => [...document.querySelectorAll('[aria-label="Prikaz obavijesti"] button')].map((b) => b.textContent);

describe("NotificationBell archive", () => {
  it("uses the two-tone bell on the navigation button", () => {
    mount();
    const bell = document.querySelector('button[data-rail-art="bell"] svg[data-art="bell"]');
    expect(bell?.querySelectorAll("[fill]").length).toBeGreaterThan(1);
  });
  it("returns from a filtered empty view to the inbox and focuses its heading", () => {
    mount();
    act(() => button(labels.filterRead).click());
    expect(document.body.textContent).toContain(labels.noneRead);
    act(() => button("Sve obavijesti").click());
    expect(document.activeElement).toBe(document.querySelector('[role="dialog"] h2'));
    expect(document.body.textContent).toContain("Novi komentar na radu");
    expect(document.body.textContent).not.toContain(labels.noneRead);
  });

  it("returns keyboard focus to the row after dismissing its options", () => {
    mount();
    const more = button("Mogućnosti: Novi komentar na radu");
    act(() => more.click());
    button(labels.muteKind.comment ?? "").focus();
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(document.activeElement).toBe(more);
    expect(more.getAttribute("aria-expanded")).toBe("false");
  });

  it("links expanded related entries to their toggle and undoes the entire group", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const item = { read: false, href: "/x", when: "3. 11.", kind: "comment" as const };
    const entries = [{ ...item, id: "a", text: "Noviji" }, { ...item, id: "b", text: "Stariji" }];
    act(() => root!.render(<NotificationBell entries={entries} unread={2} status="ready" labels={labels} defaultOpen onOpenEntry={() => {}} />));
    const expand = button(labels.showRest(1));
    act(() => expand.click());
    expect(document.getElementById(expand.getAttribute("aria-controls")!)?.textContent).toContain("Stariji");
    act(() => button(labels.hideOne).click());
    expect(views()).toContain("Arhivirano (2)");
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toContain(labels.count(2));
    act(() => button("Poništi").click());
    expect(views()).toContain("Arhivirano (0)");
    expect(document.body.textContent).toContain("Stariji");
  });

  it("moves a line to its own view and takes it back with Poništi", () => {
    mount();
    act(() => button(labels.hideOne).click());
    expect(views()).toEqual(["Sve", "Nepročitane (0)", "Pročitane", "Arhivirano (1)"]);
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe("Premješteno u arhivu.");

    act(() => button(/^Arhivirano/).click());
    expect(document.body.textContent).toContain("Novi komentar na radu");

    act(() => button("Poništi").click());
    expect(views()).toEqual(["Sve", "Nepročitane (1)", "Pročitane", "Arhivirano (0)"]);
    expect([...document.querySelectorAll("button")].some((b) => b.textContent === "Poništi")).toBe(false);
  });

  it("takes back only what that action archived, not a restore done after it", () => {
    mount({ two: true });
    act(() => button(labels.hideOne).click());
    act(() => button(labels.hideOne).click());
    act(() => button(/^Arhivirano/).click());
    act(() => button(labels.restore).click());
    expect(views()).toEqual(["Sve", "Nepročitane (1)", "Pročitane", "Arhivirano (1)"]);

    act(() => button("Poništi").click());
    expect(views()).toEqual(["Sve", "Nepročitane (2)", "Pročitane", "Arhivirano (0)"]);
  });

  it("writes nothing to the browser and drops this visit's memory when the account changes", () => {
    mount({ owner: "p1" });
    act(() => button("Mogućnosti: Novi komentar na radu").click());
    act(() => button(labels.muteKind.comment ?? "").click());
    expect(views()).toEqual(["Sve", "Nepročitane (0)", "Pročitane", "Arhivirano (1)"]);
    expect(localStorage.length).toBe(0);
    unmount();

    mount({ owner: "p2" });
    expect(views()).toEqual(["Sve", "Nepročitane (1)", "Pročitane", "Arhivirano (0)"]);
  });

  describe("with the server's archive", () => {
    const store = (over: Partial<NotificationArchive> = {}) => {
      const calls: string[] = [];
      const archive: NotificationArchive = {
        archived: new Set(), snoozed: new Map(), muted: new Set(),
        archive: (ids) => calls.push(`archive ${ids.join(",")}`),
        snooze: (ids, until) => calls.push(`snooze ${ids.join(",")} ${until > Date.now()}`),
        restore: (ids) => calls.push(`restore ${ids.join(",")}`),
        mute: (kind, muted) => calls.push(`mute ${kind} ${muted}`),
        ...over,
      };
      return { calls, archive };
    };

    it("keeps an icon-only kind visible and never unmutes unrelated entries when restored", () => {
      const muted = new Set(["comment"] as const);
      mount({ archive: store({ muted }).archive, canMute: false });
      expect(views()).toEqual(["Sve", "Nepročitane (1)", "Pročitane", "Arhivirano (0)"]);
      expect(document.querySelector('[aria-label="Mogućnosti: Novi komentar na radu"]')).toBeNull();
      unmount();
      const { calls, archive } = store({ muted, archived: new Set(["a"]) });
      mount({ archive, canMute: false });
      act(() => button(/^Arhivirano/).click());
      act(() => button(labels.restore).click());
      expect(calls).toEqual(["restore a"]);
    });

    it("asks the host to archive, snooze and mute, and keeps the line until the host confirms", () => {
      const { calls, archive } = store();
      mount({ archive });
      act(() => button(labels.hideOne).click());
      act(() => button(labels.snooze ?? "").click());
      act(() => button("Mogućnosti: Novi komentar na radu").click());
      act(() => button(labels.muteKind.comment ?? "").click());
      expect(calls).toEqual(["archive a", "snooze a true", "mute comment true"]);
      // Nothing is confirmed by the host: the bell shows the server's state, not its own guess.
      expect(views()).toEqual(["Sve", "Nepročitane (1)", "Pročitane", "Arhivirano (0)"]);
      expect(localStorage.length).toBe(0);
    });

    it("shows what the server archived, snoozed or muted, and asks to restore it", () => {
      const { calls, archive } = store({ archived: new Set(["a"]) });
      mount({ archive });
      expect(views()).toEqual(["Sve", "Nepročitane (0)", "Pročitane", "Arhivirano (1)"]);
      act(() => button(/^Arhivirano/).click());
      act(() => button(labels.restore).click());
      expect(calls).toEqual(["restore a"]);
    });

    it("hides a line whose snooze is still running and a muted kind", () => {
      mount({ archive: store({ snoozed: new Map([["a", Date.now() + 3_600_000]]) }).archive });
      expect(views()[3]).toBe("Arhivirano (1)");
      unmount();
      mount({ archive: store({ muted: new Set(["comment"]) }).archive });
      expect(views()[3]).toBe("Arhivirano (1)");
    });

    it("offers neither archive nor snooze for a line the server does not keep the archive of", () => {
      mount({ archive: store().archive, archivable: false });
      act(() => button("Mogućnosti: Novi komentar na radu").click());
      expect([...document.querySelectorAll("button")].some((b) => b.textContent === labels.hideOne)).toBe(false);
      expect([...document.querySelectorAll("button")].some((b) => b.textContent === labels.snooze)).toBe(false);
    });
    it("still lets a muted kind come back for a line without archive support", () => {
      const { calls, archive } = store({ muted: new Set(["comment"]) });
      mount({ archive, archivable: false });
      act(() => button(/^Arhivirano/).click());
      act(() => button(labels.restore).click());
      expect(calls).toEqual(["mute comment false"]);
    });
  });

  const frame = () => act(async () => { await new Promise((done) => requestAnimationFrame(() => done(undefined))); });

  it("moves the focus to the next line still shown, and to the heading once none is left", async () => {
    mount({ two: true });
    act(() => button(labels.hideOne).focus());
    act(() => button(labels.hideOne).click());
    await frame();
    expect(document.activeElement?.textContent).toContain("Drugi komentar");

    act(() => button(labels.snooze ?? labels.hideOne).click());
    await frame();
    expect(document.activeElement?.tagName).toBe("H2");
    expect(document.activeElement?.closest("[role=dialog]")).not.toBeNull();
  });
});

const tab = (shiftKey = false) => act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true })); });

describe("NotificationBell arrival card", () => {
  const entry = (id: string, text: string) => ({ id, text, when: "3. 11. 2026.", read: false, href: `/student/radni-prostor/${id}`, kind: "comment" as const });
  const archiveOf = (snoozed: ReadonlyMap<string, number>): NotificationArchive => ({
    archived: new Set(), snoozed, muted: new Set(), archive: () => {}, snooze: () => {}, restore: () => {}, mute: () => {},
  });
  const render = (entries: ReturnType<typeof entry>[], archive: NotificationArchive) => act(() => root!.render(
    <NotificationBell entries={entries} unread={entries.length} status="ready" labels={labels} onOpenEntry={() => {}} archive={archive} />,
  ));
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });
  const toastShown = (text: string) => [...document.querySelectorAll("a")].some((a) => a.textContent === text);

  it("says nothing about a line another device snoozed before it was ever seen here, and announces it once the snooze is over", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const a = entry("a", "Prvi komentar");
    const b = entry("b", "Odgođeni komentar");
    render([a], archiveOf(new Map()));
    render([a, b], archiveOf(new Map([["b", Date.now() + 3_600_000]])));
    expect(toastShown(b.text)).toBe(false);
    // The snooze ran out (the server no longer reports it): the line counts as new.
    render([a, b], archiveOf(new Map([["b", Date.now() - 1]])));
    expect(toastShown(b.text)).toBe(true);
  });

  it("permits only selected priorities through quiet hours, keeping snoozed notices suppressed", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const words = { ...labels, filterSnoozed: () => "Odgođeno" };
    const draw = (extra: ReturnType<typeof entry>[]) => act(() => root!.render(
      <NotificationBell entries={[entry("a", "Prvi komentar"), ...extra]} unread={1 + extra.length} status="ready"
        owner="student-one" settings={<p>Postavke</p>} labels={words} onOpenEntry={() => {}} hushed
        archive={archiveOf(new Map([["z", Date.now() + 60_000]]))} />
    ));
    draw([]);
    draw([entry("b", "Bez prioriteta")]);
    expect(toastShown("Bez prioriteta")).toBe(false);
    act(() => button("Obavijesti, nepročitanih: 2").click());
    act(() => button(labels.settings).click());
    act(() => document.querySelector("summary")!.click());
    act(() => document.querySelector<HTMLInputElement>('details input[type="checkbox"]')!.click());
    expect(document.querySelector("summary")?.textContent).toBe("Prioriteti (1)");
    for (let i = 0; i < 2; i++) act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    draw([entry("b", "Bez prioriteta"), entry("z", "Odgođeni komentar"), entry("c", "Prioritetni komentar")]);
    expect(toastShown("Odgođeni komentar")).toBe(false);
    expect(toastShown("Prioritetni komentar")).toBe(true);
  });

  it("still announces a plain new line", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const a = entry("a", "Prvi komentar");
    render([a], archiveOf(new Map()));
    render([a, entry("c", "Novi komentar")], archiveOf(new Map()));
    expect(toastShown("Novi komentar")).toBe(true);
  });
});

describe("NotificationBell modal windows", () => {
  it("makes the page inert and wraps Tab inside the panel while it is a window, and gives the page back after", () => {
    mount();
    const bell = button("Obavijesti, nepročitanih: 1");
    expect(bell.closest("[inert]")).toBeNull();
    act(() => button(labels.popOut).click());
    expect(bell.closest("[inert]")).not.toBeNull();
    expect(document.querySelector("[role=dialog][aria-modal=true]")?.closest("[inert]")).toBeNull();

    const stops = [...document.querySelectorAll<HTMLElement>("[role=dialog] button")].filter((b) => b.closest("[inert]") === null);
    stops[stops.length - 1]?.focus();
    tab();
    expect(document.activeElement).toBe(stops[0]);
    tab(true);
    expect(document.activeElement).toBe(stops[stops.length - 1]);

    act(() => button(labels.popIn).click());
    expect(bell.closest("[inert]")).toBeNull();
  });

  it("keeps the live region out of the inert page, so archiving in the window is still said", () => {
    mount();
    act(() => button(labels.popOut).click());
    const live = document.querySelector('[aria-live="polite"]');
    expect(live?.closest("[inert]")).toBeNull();
    act(() => button(labels.hideOne).click());
    expect(live?.textContent).toBe("Premješteno u arhivu.");
  });

  it("dismisses settings only after the tap and leaves the widened inbox in place", () => {
    mount({ settings: <button>Postavka</button> });
    act(() => button(labels.popOut).click());
    const gear = button(labels.settings);
    act(() => gear.click());
    const box = document.getElementById(gear.getAttribute("aria-controls")!)!;
    const layer = box.parentElement!;
    expect(box.contains(document.activeElement)).toBe(true);
    act(() => { layer.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(box.isConnected).toBe(true);
    act(() => layer.click());
    expect(box.isConnected).toBe(false);
    expect(document.activeElement).toBe(gear);
    expect(button(labels.popIn).closest("[inert]")).toBeNull();
  });

  it("closes a previous row menu, skips hidden controls and restores focus one layer at a time", () => {
    mount({ settings: <><button>Postavka</button><button hidden>Skriveno</button></> });
    const more = button("Mogućnosti: Novi komentar na radu");
    act(() => more.click());
    const gear = button(labels.settings);
    act(() => gear.click());
    expect(more.getAttribute("aria-expanded")).toBe("false");
    const first = document.activeElement;
    button("Postavka").focus();
    tab();
    expect(document.activeElement).toBe(first);
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(document.activeElement).toBe(gear);
    expect(gear.getAttribute("aria-expanded")).toBe("false");
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyN", altKey: true })); });
    expect(document.activeElement).toBe(button("Obavijesti, nepročitanih: 1"));
  });

  it("holds the focus in the settings window and makes the panel behind it inert", () => {
    mount({ settings: <button type="button">Jedna postavka</button> });
    act(() => button(labels.settings).click());
    const close = [...document.querySelectorAll<HTMLElement>("[role=dialog][aria-modal=true] button")];
    expect(close).toHaveLength(2);
    expect(button(labels.popOut).closest("[inert]")).not.toBeNull();

    close[1]?.focus();
    tab();
    expect(document.activeElement).toBe(close[0]);
    tab(true);
    expect(document.activeElement).toBe(close[1]);

    act(() => close[0]?.click());
    expect(button(labels.popOut).closest("[inert]")).toBeNull();
    expect(document.activeElement).toBe(button(labels.settings));
  });

  it("gives the focus back to the bell once Escape has closed the window and lifted its inert", () => {
    mount();
    const bell = button("Obavijesti, nepročitanih: 1");
    act(() => button(labels.popOut).click());
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(bell.closest("[inert]")).toBeNull();
    expect(document.activeElement).toBe(bell);
  });
});

describe("NotificationBell row actions (DIZ-OBAVIJESTI-RADNJE)", () => {
  const rich = {
    ...baseLabels, hideOne: "Arhiviraj", restore: "Vrati", markWord: "Pročitano", rowAction: (word: string, text: string) => `${word}: ${text}`,
    filterSnoozed: (n: number) => `Odgođeno (${n})`, noneSnoozed: "Nema odgođenih obavijesti.", returnsAt: (time: string) => `Vraća se u ${time}`,
    snoozedSaid: (time: string) => `Odgođeno, vraća se u ${time}.`, readSaid: "Označeno kao pročitano.", returnedSaid: "Odgođena obavijest se vratila.",
  };
  const A = "Novi komentar na radu";
  const B = "Drugi komentar";

  // A host that keeps the server's state in memory, as ShellNotifications does over the contract.
  function Harness({ confirms }: { confirms: boolean }) {
    const [snoozed, setSnoozed] = useState<ReadonlyMap<string, number>>(new Map());
    const [archived, setArchived] = useState<ReadonlySet<string>>(new Set());
    const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
    const archive: NotificationArchive = {
      archived, snoozed, muted: new Set(),
      archive: (ids) => setArchived((was) => new Set([...was, ...ids])),
      snooze: (ids, until) => setSnoozed((was) => new Map([...was, ...ids.map((id) => [id, until] as const)])),
      restore: (ids) => { setArchived((was) => new Set([...was].filter((id) => !ids.includes(id)))); setSnoozed((was) => new Map([...was].filter(([id]) => !ids.includes(id)))); },
      mute: () => {},
    };
    const line = (id: string, text: string) => ({ id, text, when: "3. 11. 2026.", read: readIds.has(id), href: `/student/radni-prostor/${id}`, kind: "comment" as const });
    const entries = [line("a", A), line("b", B)];
    return (
      <NotificationBell entries={entries} unread={entries.filter((e) => !e.read).length} status="ready" labels={rich} defaultOpen archive={archive}
        onOpenEntry={() => {}} onMarkRead={(e, onConfirmed) => {
          setReadIds((was) => new Set([...was, e.id]));
          if (confirms) onConfirmed?.();
        }} />
    );
  }
  const mountHarness = (confirms = true) => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<Harness confirms={confirms} />));
  };
  const status = () => document.querySelector('[aria-live="polite"]')?.textContent;
  const frame = () => act(async () => { await new Promise((done) => requestAnimationFrame(() => done(undefined))); });
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => { vi.useRealTimers(); });

  it("filters locally, clears the query and reveals row actions from the compact menu", () => {
    window.matchMedia = ((query: string) => Object.assign(new EventTarget(), { matches: query === "(max-width: 767.98px)", media: query })) as typeof window.matchMedia;
    mountHarness();
    const search = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    const set = (text: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, text);
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    set("DRUGI");
    expect(document.querySelector('a[href$="/a"]')).toBeNull();
    expect(document.querySelector('a[href$="/b"]')).not.toBeNull();
    set("Nepostojeća obavijest");
    act(() => button("Očisti pretragu").click());
    expect(document.activeElement).toBe(search);
    expect(search.closest('[role="dialog"]')?.getAttribute("data-open")).toBe("true");
    const action = button("Arhiviraj: " + A);
    expect(action.closest("[hidden]")).not.toBeNull();
    act(() => button("Mogućnosti: " + A).click());
    expect(action.closest("[hidden]")).toBeNull();
    act(() => { action.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(action.closest("[hidden]")).toBeNull();
  });

  it("gives every line its three actions, each named with the line's text, and the view Odgođeno with a count", () => {
    mountHarness();
    for (const name of [`Pročitano: ${A}`, `Odgodi 1 h: ${A}`, `Arhiviraj: ${A}`]) expect(button(name)).toBeTruthy();
    expect(button(`Odgodi 1 h: ${A}`).textContent).toBe("Odgodi 1 h");
    expect(views()).toEqual(["Sve", "Nepročitane (2)", "Pročitane", "Odgođeno (0)", "Arhivirano (0)"]);
  });

  it("keeps the compact filters named, counted and selectable when their words are hidden", () => {
    mountHarness();
    act(() => button(`Odgodi 1 h: ${A}`).click());
    act(() => button(`Arhiviraj: ${B}`).click());
    for (const word of ["Odgođeno (1)", "Arhivirano (1)"]) {
      const choice = button(word);
      expect(choice.getAttribute("aria-label")).toBe(word);
      expect(choice.title).toBe(word);
      expect(choice.querySelector('[aria-hidden="true"][data-count="1"] svg')).toBeTruthy();
      act(() => choice.click());
      expect(choice.getAttribute("aria-pressed")).toBe("true");
      expect(button("Sve").getAttribute("aria-pressed")).toBe("false");
    }
  });

  it("marks a line read, says so, and keeps the focus on that line", async () => {
    mountHarness();
    act(() => button(`Pročitano: ${A}`).click());
    await frame();
    expect(status()).toBe("Označeno kao pročitano.");
    expect(views()[1]).toBe("Nepročitane (1)");
    expect(document.activeElement?.textContent).toContain(A);
  });

  it("only announces the new unread count when the host does not confirm the action", () => {
    mountHarness(false);
    act(() => button(`Pročitano: ${A}`).click());
    expect(views()[1]).toBe("Nepročitane (1)");
    expect(status()).toBe(rich.changed(1));
  });

  it("snoozes for an hour: says when it returns, moves the focus on, lists it under Odgođeno and brings it back by itself", async () => {
    mountHarness();
    act(() => button(`Odgodi 1 h: ${A}`).click());
    await frame();
    expect(status()).toMatch(/^Odgođeno, vraća se u \d{2}:\d{2}\.$/);
    expect(document.activeElement?.textContent).toContain(B);
    expect(views()[3]).toBe("Odgođeno (1)");
    expect(views()[0]).toBe("Sve");

    act(() => button(/^Odgođeno/).click());
    expect(document.body.textContent).toMatch(/Vraća se u \d{2}:\d{2}/);
    expect(button(`Vrati: ${A}`)).toBeTruthy();

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: Date.now() });
    // The timer was set under real timers; draw again under the fake ones by snoozing the other line.
    act(() => button(/^Sve/).click());
    act(() => button(`Odgodi 1 h: ${B}`).click());
    act(() => { vi.advanceTimersByTime(3_600_000 + 100); });
    expect(views()[3]).toBe("Odgođeno (0)");
    expect(status()).toBe("Odgođena obavijest se vratila.");
    expect(document.body.textContent).toContain(B);
  });

  it("keeps undo available while focused and expires it after moving away", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mountHarness();
    act(() => button(`Arhiviraj: ${A}`).click());
    const undo = button("Poništi");
    act(() => undo.focus());
    act(() => { vi.advanceTimersByTime(7000); });
    expect(document.activeElement).toBe(undo);
    act(() => undo.blur());
    act(() => { vi.advanceTimersByTime(7000); });
    expect(undo.isConnected).toBe(false);
  });

  it("archives with Poništi that takes it back", () => {
    mountHarness();
    act(() => button(`Arhiviraj: ${A}`).click());
    expect(status()).toBe("Premješteno u arhivu.");
    expect(views()[4]).toBe("Arhivirano (1)");
    act(() => button("Poništi").click());
    expect(views()[4]).toBe("Arhivirano (0)");
    expect(button(`Arhiviraj: ${A}`)).toBeTruthy();
  });

  it.each(["America/New_York", "Europe/London", "Pacific/Auckland"])("says the return time of a snoozed line in Zagreb on a device in %s", async (zone) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-07-01T12:00:00Z") }); // 14:00 in Zagreb
    try {
      mountHarness();
      act(() => button(`Odgodi 1 h: ${A}`).click());
      await frame();
      expect(status()).toBe("Odgođeno, vraća se u 15:00.");
      act(() => button(/^Odgođeno/).click());
      expect(document.body.textContent).toContain("Vraća se u 15:00");
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  it("shows an empty note under Odgođeno and takes a snoozed line back with Vrati", () => {
    mountHarness();
    act(() => button(/^Odgođeno/).click());
    expect(document.body.textContent).toContain("Nema odgođenih obavijesti.");
    act(() => button(/^Sve/).click());
    act(() => button(`Odgodi 1 h: ${A}`).click());
    act(() => button(/^Odgođeno/).click());
    act(() => button(`Vrati: ${A}`).click());
    expect(views()[3]).toBe("Odgođeno (0)");
  });
});
