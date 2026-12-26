// @vitest-environment jsdom
// WEB-V19-DNEVNIK-STUDENT: the journal page mounted in jsdom with a test double for the client.
// Invented texts only.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { actionsHr } from "../../shared/actions/messages.hr";
import { practiceJournalText as t } from "./messages.hr";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };
const signIn = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("@/client/api", () => ({ createApi: vi.fn(), goToSignIn: signIn }));
const { default: PracticeJournalPage } = await import("./PracticeJournalPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const NOW = () => new Date(2026, 3, 15, 12, 0, 0);
const PLACEMENT = { placementId: "11111111-1111-4111-8111-111111111111", mentorshipId: "m1", organisationName: "Ogledna d.o.o.", startsOn: "2026-03-02", endsOn: "2026-06-30", entryCount: 1, signedThrough: "2026-04-05" };
const ENTRY = { entryId: "e1", date: "2026-04-01", hours: 2, text: "Ogledni zapis o oglednom poslu.", correctsEntryId: null, createdAt: "2026-04-01T10:00:00Z" };
const SIGNOFF = { signoffId: "s1", throughDate: "2026-04-05", entryCount: 1, entriesSha256: "0".repeat(64), comment: "Ogledni komentar mentora.", signedAt: "2026-04-06T08:00:00Z", mentor: { id: "t1", givenName: "Mentor", familyName: "Ogledni" } };

function apiOf(routes: Record<string, () => Answer>) {
  const calls: { id: string; input: { body?: unknown } }[] = [];
  const fn = vi.fn(async (id: string, input: { body?: unknown }) => { calls.push({ id, input }); return routes[id]!(); });
  return { calls, call: () => fn as never };
}
const ok = (body: unknown, status = 200): Answer => ({ ok: true, status, body });

describe("PracticeJournalPage in the browser", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); signIn.mockClear(); push.mockClear(); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  // Each render is a new visit: a new root, so no state carries over from the one before.
  const render = async (call: () => never) => {
    act(() => root?.unmount());
    root = createRoot(host);
    await act(async () => { root?.render(h(PracticeJournalPage, { call, now: NOW })); });
  };
  const text = () => host.textContent ?? "";

  const typeEntry = async (value: string) => {
    const area = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const click = async (label: string) => {
    const button = [...host.querySelectorAll("button")].find(b => b.textContent === label)!;
    await act(async () => button.click());
  };

  const guarded = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
  const journal = () => apiOf({
    "practice.placements.get": () => ok({ placements: [PLACEMENT, { ...PLACEMENT, placementId: "p2", organisationName: "Druga praksa" }] }),
    "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }),
    "practice.entries.post": () => ok({ entryId: "e2" }, 201),
  });

  it("warns before leaving via an app link, lets the student stay, and follows the original route on confirmation", async () => {
    await render(journal().call);
    await typeEntry("Privremeni tekst");
    const back = host.querySelector<HTMLAnchorElement>("a[href$='/student/moji-zadaci']")!;
    await act(async () => back.click());
    expect(text()).toContain(t.leaveBody);
    await click(t.stay);
    expect(push).not.toHaveBeenCalled();
    expect(host.querySelector("textarea")!.value).toBe("Privremeni tekst");
    await act(async () => back.click());
    await click(t.leave);
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/moji-zadaci");
  });

  it("only dismisses safely after a deliberate single-finger downward swipe on the mobile heading", async () => {
    await render(journal().call);
    await typeEntry("Privremeni tekst");
    await act(async () => host.querySelector<HTMLAnchorElement>("a[href$='/student/moji-zadaci']")!.click());
    const title = host.querySelector("dialog h2")!;
    const touch = (element: Element, event: string, x: number, y: number, primary = true) => {
      element.dispatchEvent(Object.assign(new Event(event, { bubbles: true }),
        { pointerId: 1, pointerType: "touch", isPrimary: primary, clientX: x, clientY: y }));
    };
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    try {
      await act(async () => {
        touch(title, "pointerdown", 10, 10);
        touch(title, "pointerup", 100, 110);
        touch(title, "pointerdown", 10, 10);
        touch(title, "pointercancel", 10, 80);
        touch(title, "pointerup", 10, 110);
        touch(title, "pointerdown", 10, 10);
        touch(title, "pointerdown", 20, 10, false);
        touch(title, "pointerup", 10, 110);
        touch(host.querySelector("dialog p")!, "pointerdown", 10, 10);
        touch(title, "pointerup", 10, 110);
      });
      expect(host.querySelector("dialog")).not.toBeNull();
      await act(async () => {
        touch(title, "pointerdown", 10, 10);
        touch(title, "pointerup", 10, 110);
      });
      expect(host.querySelector("dialog")).toBeNull();
      expect(push).not.toHaveBeenCalled();
      expect(host.querySelector("textarea")!.value).toBe("Privremeni tekst");
      expect(guarded()).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });

  it("keeps a draft through a lost POST and failed check, then detects a matching server entry without posting again", async () => {
    let reads = 0;
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => {
        reads += 1;
        if (reads === 2) throw Error("offline");
        return ok({ entries: reads === 1 ? [] : [{ ...ENTRY, date: "2026-04-15", hours: 1 }], signoffs: [] });
      },
      "practice.entries.post": () => { throw Error("response lost"); },
    });
    await render(d.call);
    await typeEntry(ENTRY.text);
    await click(t.save);
    expect(text()).toContain(t.unknown);
    await click(t.check);
    expect(text()).toContain(t.checkFailed);
    expect(host.querySelector("textarea")!.value).toBe(ENTRY.text);
    expect(guarded()).toBe(true);
    await click(t.check);
    expect(text()).toContain(t.matchTitle);
    await click(t.keep);
    expect(host.querySelector("textarea")!.value).toBe(ENTRY.text);
    await click(t.check);
    await click(t.removeDraft);
    expect(host.querySelector("textarea")!.value).toBe("");
    expect(host.querySelector("[data-testid=entry]")!.textContent).toContain(ENTRY.text);
    expect(guarded()).toBe(false);
    expect(text()).not.toContain(t.saved);
    expect(d.calls.filter(c => c.id === "practice.entries.post")).toHaveLength(1);
  });

  it.each(["Noviji nacrt", ""])("checks the submitted text while preserving the newer form value %j", async (newer) => {
    let posted = false;
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: posted ? [{ ...ENTRY, date: "2026-04-15", hours: 1 }] : [], signoffs: [] }),
      "practice.entries.post": () => { posted = true; throw Error("response lost"); },
    });
    await render(d.call);
    await typeEntry(ENTRY.text);
    await click(t.save);
    await typeEntry(newer);
    await click(t.check);
    expect(text()).toContain(t.previousMatched);
    expect(text()).not.toContain(t.removeDraft);
    expect(text()).not.toContain(t.saved);
    expect(host.querySelector("textarea")!.value).toBe(newer);
    expect(guarded()).toBe(newer !== "");
    expect(d.calls.filter(c => c.id === "practice.entries.post")).toHaveLength(1);
  });

  it("ignores synchronous duplicate submission and still checks the final journal slot on return", async () => {
    let full = false;
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [
        { ...PLACEMENT, entryCount: full ? 400 : 399 }, { ...PLACEMENT, placementId: "p2" },
      ] }),
      "practice.entries.get": () => ok({ entries: full ? [{ ...ENTRY, date: "2026-04-15", hours: 1 }] : [], signoffs: [] }),
      "practice.entries.post": () => {
        if (full) return ok({ entryId: "e3" }, 201);
        full = true;
        throw Error("response lost");
      },
    });
    await render(d.call);
    await typeEntry(ENTRY.text);
    await act(async () => {
      for (let i = 0; i < 2; i++) host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(d.calls.filter(c => c.id === "practice.entries.post")).toHaveLength(1);
    await click(t.openPlacement);
    await typeEntry("Druga praksa");
    await click(t.save);
    await click(t.openPlacement);
    await click(t.check);
    expect(text()).toContain(t.matchTitle);
    expect(d.calls.filter(c => c.id === "practice.entries.post")).toHaveLength(2);
  });

  it("checks a correction separately from the original and writes again only after explicit save", async () => {
    let writes = 0;
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT, { ...PLACEMENT, placementId: "p2" }] }),
      "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }),
      "practice.entries.post": () => ++writes === 1 ? { ok: false, code: "unavailable", status: 503 } : ok({ entryId: "e2" }, 201),
    });
    await render(d.call);
    await typeEntry("Odvojeni nacrt");
    await click(t.correct);
    await click(t.save);
    await click(t.openPlacement);
    expect(text()).not.toContain(t.unknown);
    await click(t.openPlacement);
    expect(text()).toContain(t.unknown);
    await click(t.check);
    expect(text()).toContain(t.notMatched);
    expect(writes).toBe(1);
    await click(t.save);
    expect(writes).toBe(2);
    expect(text()).toContain(t.savedCorrection);
    expect(host.querySelector("textarea")!.value).toBe("Odvojeni nacrt");
    expect(guarded()).toBe(true);
  });

  it("a refusal after a lost answer keeps the draft and does not say the entry was not saved", async () => {
    let writes = 0;
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: [], signoffs: [] }),
      "practice.entries.post": () => ++writes === 1 ? { ok: false, code: "unavailable", status: 503 } : { ok: false, code: "conflict", status: 409 },
    });
    await render(d.call);
    await typeEntry("Nacrt izgubljenog odgovora");
    await click(t.save);
    expect(text()).toContain(t.unknown);
    await click(t.check);
    await click(t.save);
    expect(writes).toBe(2);
    expect(text()).toContain(actionsHr.afterUnknown.other);
    expect(host.querySelector("textarea")!.value).toBe("Nacrt izgubljenog odgovora");
  });

  it("adjusts an open confirmation when the keyboard moves and does not follow pinch zoom", async () => {
    const viewport = Object.assign(new EventTarget(), { height: 360, offsetTop: 16, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    try {
      await render(journal().call);
      await typeEntry("Privremeni tekst");
      const back = host.querySelector<HTMLAnchorElement>("a[href$='/student/moji-zadaci']")!;
      back.focus();
      await act(async () => back.click());
      const dialog = host.querySelector("dialog")!;
      const style = dialog.parentElement!.style;
      expect(style.getPropertyValue("--visible-bottom")).toBe("376px");
      viewport.height = 250;
      viewport.dispatchEvent(new Event("resize"));
      expect(style.getPropertyValue("--visible-height")).toBe("250px");
      viewport.offsetTop = 34;
      viewport.dispatchEvent(new Event("scroll"));
      expect(style.getPropertyValue("--visible-bottom")).toBe("284px");
      viewport.scale = 2;
      viewport.dispatchEvent(new Event("resize"));
      expect(style.getPropertyValue("--visible-bottom")).toBe("");
      await act(async () => { dialog.dispatchEvent(new Event("cancel", { cancelable: true })); });
      expect(push).not.toHaveBeenCalled();
      expect(host.querySelector("dialog")).toBeNull();
      expect(document.activeElement).toBe(back);
      viewport.scale = 1;
      viewport.dispatchEvent(new Event("resize"));
      expect(style.getPropertyValue("--visible-height")).toBe("");
    } finally { vi.unstubAllGlobals(); }
  });

  it("reveals a covered journal field on keyboard resize only when it has focus", async () => {
    const viewport = Object.assign(new EventTarget(), { height: 360, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    try {
      await render(journal().call);
      const field = host.querySelector("textarea")!;
      field.scrollIntoView = vi.fn();
      field.getBoundingClientRect = () => new DOMRect(0, 330, 200, 80);
      viewport.dispatchEvent(new Event("resize"));
      expect(field.scrollIntoView).not.toHaveBeenCalled();
      field.focus();
      viewport.dispatchEvent(new Event("resize"));
      expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
      viewport.height = 720;
      viewport.dispatchEvent(new Event("resize"));
      expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it("does not interrupt in-page jumps, modified clicks or downloads", async () => {
    await render(journal().call);
    await typeEntry("Moje bilješke");
    const link = host.querySelector<HTMLAnchorElement>("nav a")!;
    const activate = async (ctrlKey = false) => {
      link.addEventListener("click", event => { expect(event.defaultPrevented).toBe(false); event.preventDefault(); }, { once: true });
      await act(async () => { link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey })); });
      expect(host.querySelector("dialog")).toBeNull();
    };
    await activate();
    link.href = "/aplikacija/student/moji-zadaci";
    await activate(true);
    link.download = "primjer";
    await activate();
  });

  it("guards all placements until the last unsaved entry is saved or the page unmounts", async () => {
    const d = journal();
    await render(d.call);
    expect(guarded()).toBe(false);
    await typeEntry("Prva");
    await click(t.openPlacement);
    expect(guarded()).toBe(true);
    expect(host.querySelector("[data-testid=placement]")!.textContent).toContain(t.unsaved);
    await typeEntry("Druga");
    await click(t.save);
    expect(guarded()).toBe(true);
    await click(t.openPlacement);
    await click(t.save);
    expect(guarded()).toBe(false);
    await typeEntry("Treća");
    expect(guarded()).toBe(true);
    await render(d.call);
    expect(guarded()).toBe(false);
  });

  it("does not mistake the original date for an edit when a placement ends overnight", async () => {
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [{ ...PLACEMENT, endsOn: "2026-04-15" }] }),
      "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }),
      "practice.entries.post": () => ok({ entryId: "e2" }, 201),
    });
    await render(d.call);
    await click(t.correct);
    await click(t.cancelCorrection);
    expect(guarded()).toBe(false);
    await typeEntry("Zadnji zapis");
    await click(t.save);
    expect(guarded()).toBe(false);
    await act(async () => { root?.render(h(PracticeJournalPage, { call: d.call, now: () => new Date(2026, 3, 16) })); });
    expect(host.querySelector("form")).toBeNull();
    expect(text()).not.toContain(t.unsaved);
    expect(guarded()).toBe(false);
  });

  it("protects only changed corrections and removes the guard if the student undoes the edit", async () => {
    await render(journal().call);
    await click(t.correct);
    expect(guarded()).toBe(false);
    await typeEntry("");
    expect(guarded()).toBe(true);
    await typeEntry(ENTRY.text);
    expect(guarded()).toBe(false);
    await typeEntry("Ispravak");
    await click(t.save);
    expect(guarded()).toBe(false);
  });

  it("restores the new draft when a correction is cancelled or successfully saved", async () => {
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }),
      "practice.entries.post": () => ok({ entryId: "e2" }, 201),
    });
    await render(d.call);
    await typeEntry("Novi nacrt");
    await click(t.correct);
    await typeEntry("Ispravak");
    await click(t.cancelCorrection);
    expect(host.querySelector("textarea")!.value).toBe("Novi nacrt");
    await click(t.correct);
    await typeEntry("Dovršen ispravak");
    await click(t.save);
    expect(d.calls.filter(c => c.id === "practice.entries.post").map(c => c.input.body))
      .toEqual([{ correctsEntryId: ENTRY.entryId, date: ENTRY.date, hours: 2, text: "Dovršen ispravak", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
    expect(host.querySelector("textarea")!.value).toBe("Novi nacrt");
    expect(text()).toContain(t.savedCorrection);
  });

  it("isolates drafts across placements during the visit and clears them after leaving", async () => {
    const other = { ...PLACEMENT, placementId: "p2", organisationName: "Druga praksa" };
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT, other] }),
      "practice.entries.get": () => ok({ entries: [], signoffs: [] }),
    });
    await render(d.call);
    await typeEntry("Prva praksa");
    await click(t.openPlacement);
    expect(host.querySelector("textarea")!.value).toBe("");
    await typeEntry("Druga praksa");
    await click(t.openPlacement);
    expect(host.querySelector("textarea")!.value).toBe("Prva praksa");
    await render(d.call);
    expect(host.querySelector("textarea")!.value).toBe("");
  });

  it("asks before replacing a draft, respects cancel and never posts a copy", async () => {
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: [{...ENTRY, date: "2026-04-14"}], signoffs: [] }),
    });
    await render(d.call);
    await typeEntry("😀c\u030C");
    expect(text()).toContain("2 / 4000");
    await click(t.copyYesterday);
    const dialog = host.querySelector("dialog")!;
    expect(dialog.textContent).toContain(t.replaceQuestion);
    expect(dialog.textContent).toContain(t.replaceBody);
    expect(dialog.closest("form")).toBeNull();
    expect(document.activeElement?.textContent).toBe(t.keep);
    await click(t.keep);
    expect(host.querySelector("dialog")).toBeNull();
    expect(host.querySelector("textarea")!.value).toBe("😀c\u030C");
    await click(t.copyYesterday);
    await click(t.replace);
    expect(host.querySelector("textarea")!.value).toBe(ENTRY.text);
    expect(d.calls.some(c => c.id === "practice.entries.post")).toBe(false);
  });

  it("has keyboard targets for the form, records and signatures, and focuses the invalid text", async () => {
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: [{ ...ENTRY, date: "2026-04-15", hours: 1.5 }], signoffs: [] }),
    });
    await render(d.call);
    const links = Array.from(host.querySelectorAll<HTMLAnchorElement>("nav a"));
    expect(links.map(a => a.textContent)).toEqual([t.formTitle, t.entriesTitle, t.signoffsTitle]);
    for (const link of links) {
      const target = host.querySelector<HTMLElement>(link.hash)!;
      target.focus();
      expect(document.activeElement).toBe(target);
    }
    expect(text()).toContain(t.selectedDay + ": 1,5 h");
    await click(t.save);
    expect(document.activeElement).toBe(host.querySelector("textarea"));
  });

  it("shows the entries by date, the signed mark and the mentor's comment", async () => {
    const { call } = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [SIGNOFF] }) });
    await render(call);
    expect(host.querySelectorAll("[data-testid=entry]")).toHaveLength(1);
    expect(text()).toContain(t.signedMark);
    const signoff = host.querySelector("[data-testid=signoff]")!.textContent;
    for (const part of ["Ogledni komentar mentora.", "Mentor Ogledni", "Potpisanih zapisa: 1"]) expect(signoff).toContain(part);
    expect(host.querySelector("[data-testid=entry]")!.closest("section")!.textContent).toContain(t.sum + " 2 h");
    expect(text()).toContain(t.signedThrough.replace("{date}", "05.04.2026."));
  });

  it("says loading, error, empty and 'no active practice' as four different things", async () => {
    let d = apiOf({ "practice.placements.get": () => ({ ok: false, status: 503, code: "unavailable" }) });
    await render(d.call);
    expect(text()).toContain(besideRetry(t.unavailable));
    expect(text()).not.toContain(t.noPlacements.title);
    d = apiOf({ "practice.placements.get": () => ok({ placements: [] }) });
    await render(d.call);
    expect(text()).toContain(t.noPlacements.body);
    expect(text()).not.toContain(besideRetry(t.unavailable));
    d = apiOf({ "practice.placements.get": () => ok({ placements: [{ ...PLACEMENT, endsOn: "2026-03-31" }] }), "practice.entries.get": () => ok({ entries: [], signoffs: [] }) });
    await render(d.call);
    expect(host.querySelector("[data-testid=no-active-placement]")).not.toBeNull();
    expect(text()).toContain(t.noEntries);
  });

  it("reads entries that failed to load as an error, not as an empty practice", async () => {
    const { call } = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ({ ok: false, status: 503, code: "unavailable" }) });
    await render(call);
    expect(text()).toContain(besideRetry(t.entriesUnavailable));
    expect(text()).not.toContain(t.noEntries);
  });

  it("frames the read error as an alert, marks an unsigned entry 'Čeka potpis' and says an ended practice takes no entries", async () => {
    const unsigned = { entryId: "e9", date: "2026-03-20", hours: 1, text: "Ogledni zapis.", correctsEntryId: null, createdAt: "2026-03-20T10:00:00.000Z" };
    let d = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ({ ok: false, status: 503, code: "unavailable" }) });
    await render(d.call);
    expect(host.querySelector("[role=alert]")?.textContent).toContain(besideRetry(t.entriesUnavailable));
    d = apiOf({ "practice.placements.get": () => ok({ placements: [{ ...PLACEMENT, endsOn: "2026-03-31", signedThrough: null }] }), "practice.entries.get": () => ok({ entries: [unsigned], signoffs: [] }) });
    await render(d.call);
    expect(text()).toContain(t.unsignedMark);
    expect(text()).toContain(t.endedNote);
  });

  it("reads another student's practice as not available", async () => {
    const { call } = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ({ ok: false, status: 404, code: "not_found" }) });
    await render(call);
    expect(text()).toContain(t.placementGone);
  });

  it("refuses a bad entry without calling the server, and says success only after the server answers", async () => {
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: [], signoffs: [] }),
      "practice.entries.post": () => ok({ entryId: "e2" }, 201),
    });
    await render(d.call);
    const area = host.querySelector("textarea")!;
    const submit = async () => { await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); };
    await submit();
    expect(text()).toContain(t.errors.textRequired);
    expect(d.calls.some((c) => c.id === "practice.entries.post")).toBe(false);
    expect(text()).not.toContain(t.saved);
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      set.call(area, "Ogledni novi zapis.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await submit();
    const post = d.calls.find((c) => c.id === "practice.entries.post")!;
    expect(post.input.body).toEqual({ date: "2026-04-15", hours: 1, text: "Ogledni novi zapis.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(text()).toContain(t.saved);
  });

  it("sends a correction as a new entry that names the one it corrects, and shows a refusal as a refusal", async () => {
    const d = apiOf({
      "practice.placements.get": () => ok({ placements: [PLACEMENT] }),
      "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }),
      "practice.entries.post": () => ({ ok: false, status: 409, code: "placement_closed" }),
    });
    await render(d.call);
    await act(async () => { host.querySelector<HTMLButtonElement>("[data-testid=entry] button")!.click(); });
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    const post = d.calls.find((c) => c.id === "practice.entries.post")!;
    expect(post.input.body).toMatchObject({ date: "2026-04-01", hours: 2, correctsEntryId: "e1" });
    expect(text()).toContain(t.closed);
    expect(text()).not.toContain(t.savedCorrection);
  });

  it("locks the form while saving, so an edit cannot be lost, and unlocks it after a lost answer", async () => {
    let release: (a: Answer) => void = () => undefined;
    const pending = new Promise<Answer>((resolve) => { release = resolve; });
    const fn = vi.fn(async (id: string) => {
      if (id === "practice.placements.get") return ok({ placements: [PLACEMENT] });
      if (id === "practice.entries.get") return ok({ entries: [], signoffs: [] });
      return pending;
    });
    await render(() => fn as never);
    const area = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Ogledni zapis.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(host.querySelector("textarea")!.readOnly).toBe(true);
    expect(host.querySelector("select")!.disabled).toBe(true);
    await act(async () => { release({ ok: false, status: 503, code: "unavailable" }); });
    expect(host.querySelector("textarea")!.readOnly).toBe(false);
    expect(text()).toContain(t.unknown);
    expect(guarded()).toBe(true);
  });

  it("does not cap the text by UTF-16 units", async () => {
    const { call } = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ok({ entries: [], signoffs: [] }) });
    await render(call);
    expect(host.querySelector("textarea")!.hasAttribute("maxlength")).toBe(false);
  });

  it("offers no form for a past practice, nor where the entries could not be read", async () => {
    let d = apiOf({ "practice.placements.get": () => ok({ placements: [{ ...PLACEMENT, endsOn: "2026-03-31" }] }), "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }) });
    await render(d.call);
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelector("[data-testid=entry] button")).toBeNull();
    d = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ({ ok: false, status: 404, code: "not_found" }) });
    await render(d.call);
    expect(host.querySelector("form")).toBeNull();
    d = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ({ ok: false, status: 503, code: "unavailable" }) });
    await render(d.call);
    expect(host.querySelector("form")).toBeNull();
  });

  it("shows the error of the hours field", async () => {
    const d = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ok({ entries: [], signoffs: [] }) });
    await render(d.call);
    const area = host.querySelector("textarea")!;
    const select = host.querySelector("select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Ogledni zapis.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
      select.innerHTML = '<option value="13">13</option>';
      select.value = "13";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(text()).toContain(t.errors.hoursInvalid);
    expect(d.calls.some((c) => c.id === "practice.entries.post")).toBe(false);
  });

  it("goes to sign-in when the session is gone", async () => {
    const { call } = apiOf({ "practice.placements.get": () => ({ ok: false, status: 401, code: "unauthorized" }) });
    await render(call);
    expect(signIn).toHaveBeenCalledWith("/aplikacija/student/dnevnik-prakse");
  });

  it("copies yesterday's entry into the form without saving, and offers no copy when yesterday has none", async () => {
    const yest = { ...ENTRY, entryId: "e2", date: "2026-04-14", hours: 1.5, text: "Jučerašnji ogledni zapis.", createdAt: "2026-04-14T10:00:00Z" };
    let d = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ok({ entries: [ENTRY, yest], signoffs: [] }), "practice.entries.post": () => ok({ entryId: "n" }, 201) });
    await render(d.call);
    const copy = [...host.querySelectorAll("button")].find((b) => b.textContent === t.copyYesterday)!;
    expect(copy).toBeDefined();
    await act(async () => { copy.click(); });
    expect((host.querySelector("textarea") as HTMLTextAreaElement).value).toBe("Jučerašnji ogledni zapis.");
    expect((host.querySelector("input[type=date]") as HTMLInputElement).value).toBe("2026-04-15");
    expect(text()).toContain(t.copied);
    expect(d.calls.some((c) => c.id === "practice.entries.post")).toBe(false);
    d = apiOf({ "practice.placements.get": () => ok({ placements: [PLACEMENT] }), "practice.entries.get": () => ok({ entries: [ENTRY], signoffs: [] }) });
    await render(d.call);
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === t.copyYesterday)).toBe(false);
  });
});
