// @vitest-environment jsdom
import { act, createElement, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import ShellNotifications, { POLL_MS, removeLegacyKeys } from "./ShellNotifications";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { storeLocale } from "../../../i18n/interface-locale";
import type { InboxAnswer, InboxTransport } from "./inbox";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented identifiers only.
const ID = "00000000-0000-4000-8000-000000002001";
const TARGET = "a5000000-0000-4000-8000-000000000001";
const row = { id: ID, kind: "comment_posted", targetId: TARGET, createdAt: new Date().toISOString().replace(/\.\d+Z$/, ".000Z"), readAt: null, archivedAt: null, snoozedUntil: null };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); localStorage.clear(); });

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const button = (name: string | RegExp) => {
  const found = [...document.querySelectorAll("button")].find((b) => (typeof name === "string" ? b.textContent === name || b.getAttribute("aria-label") === name : name.test(b.textContent ?? "")));
  if (found === undefined) throw new Error(`no button ${String(name)}`);
  return found;
};
const views = () => [...document.querySelectorAll('[aria-label="Prikaz obavijesti"] button')].map((b) => b.textContent);

/** A server that keeps the archive of one line and answers each step with the given status. */
function server(status: number) {
  const calls: string[] = [];
  let archivedAt: string | null = null;
  let muted: string[] = [];
  const transport: InboxTransport = {
    list: async () => ({ ok: true, body: { notifications: [{ ...row, archivedAt }], nextBefore: null } }),
    markRead: async () => ({ ok: true, body: undefined }),
    archive: async (id): Promise<InboxAnswer> => { calls.push(`archive ${id}`); if (status === 204) archivedAt = "2026-12-04T08:00:00.000Z"; return status === 204 ? { ok: true, body: undefined } : { ok: false, status }; },
    restore: async (id): Promise<InboxAnswer> => { calls.push(`restore ${id}`); archivedAt = null; return { ok: true, body: undefined }; },
    snooze: async () => ({ ok: true, body: undefined }),
    mutedKinds: async () => ({ ok: true, body: { kinds: muted } }),
    setMutedKinds: async (kinds) => { calls.push(`mute ${kinds.join(",")}`); muted = [...kinds]; return { ok: true, body: { kinds: muted } }; },
  };
  return { transport, calls };
}

async function mount(transport: InboxTransport, unread = 1) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport, owner: "p1" })));
  await flush();
  act(() => button(`Obavijesti, nepročitanih: ${unread}`).click());
}

/** A promise the test releases by hand. */
function gate() {
  let release: () => void = () => {};
  const held = new Promise<void>((done) => { release = done; });
  return { held, release };
}
const VERSION_ROW = { ...row, id: "00000000-0000-4000-8000-000000002002", kind: "assignment_version" };

describe("ShellNotifications marking an entry read", () => {
  const live = () => document.querySelector('[aria-live="polite"]')?.textContent;
  const success = "Označeno kao pročitano.";

  it("clears the previous success until the server confirms the retry for the next entry", async () => {
    const first = gate();
    const retry = gate();
    const { transport } = server(204);
    let versionReadAt: string | null = null;
    const list = vi.fn(async (): Promise<InboxAnswer> => ({
      ok: true, body: { notifications: [row, { ...VERSION_ROW, readAt: versionReadAt }], nextBefore: null },
    }));
    const markRead = vi.fn(transport.markRead)
      .mockImplementationOnce(async (id) => {
        versionReadAt = VERSION_ROW.createdAt;
        return transport.markRead(id);
      })
      .mockImplementationOnce(async () => { await first.held; return { ok: false, status: 503 }; })
      .mockImplementationOnce(async () => { await retry.held; return { ok: true, body: undefined }; });
    const mark = "Pročitano: Novi komentar uz rad";
    await mount({ ...transport, list, markRead }, 2);

    await act(async () => button("Pročitano: Nova verzija zadatka").click());
    expect(markRead.mock.calls).toEqual([[VERSION_ROW.id]]);
    expect(button("Obavijesti, nepročitanih: 1")).toBeTruthy();
    expect(live()).toBe(success);

    act(() => button(mark).click());
    await flush();
    expect(markRead.mock.calls).toEqual([[VERSION_ROW.id], [ID]]);
    expect(list).toHaveBeenCalledTimes(1);
    expect(live()).toBe("");

    await act(async () => first.release());
    expect(list).toHaveBeenCalledTimes(2);
    expect(button("Obavijesti, nepročitanih: 1")).toBeTruthy();
    expect(live()).not.toContain(success);

    act(() => button(mark).click());
    await flush();
    expect(markRead.mock.calls).toEqual([[VERSION_ROW.id], [ID], [ID]]);
    expect(button("Obavijesti, nepročitanih: 1")).toBeTruthy();
    expect(live()).not.toContain(success);

    await act(async () => retry.release());
    expect(button("Obavijesti")).toBeTruthy();
    expect(() => button(mark)).toThrow();
    expect(live()).toBe(success);
  });

  it("keeps a group actionable when one of its entries is still unread after 503", async () => {
    const failed = gate();
    const other = { ...row, id: "00000000-0000-4000-8000-000000002003" };
    const { transport } = server(204);
    let readAt: string | null = null;
    const list = vi.fn(async (): Promise<InboxAnswer> => ({
      ok: true, body: { notifications: [{ ...row, readAt }, other], nextBefore: null },
    }));
    const markRead = vi.fn(async (id: string): Promise<InboxAnswer> => {
      if (id === ID) {
        readAt = row.createdAt;
        return transport.markRead(id);
      }
      await failed.held;
      return { ok: false, status: 503 };
    });
    const mark = "Pročitano: Novi komentar uz rad (2 obavijesti)";
    await mount({ ...transport, list, markRead }, 2);

    await act(async () => button(mark).click());
    expect(markRead.mock.calls.map(([id]) => id).sort()).toEqual([ID, other.id]);
    expect(button("Obavijesti, nepročitanih: 1")).toBeTruthy();
    expect(live()).not.toContain(success);

    await act(async () => failed.release());
    expect(list).toHaveBeenCalledTimes(2);
    expect(button("Obavijesti, nepročitanih: 1")).toBeTruthy();
    expect(button(mark)).toBeTruthy();
    expect(live()).not.toContain(success);
  });
});

describe("ShellNotifications refresh batches", () => {
  it("reads each route once during mount replay and overlapping visibility and timer events", async () => {
    const delay = gate();
    const { transport } = server(204);
    const page = async (): Promise<InboxAnswer> => ({ ok: true, body: { notifications: [], nextBefore: null } });
    const routes = {
      list: vi.fn(transport.list).mockImplementationOnce(transport.list).mockImplementationOnce(async () => {
        await delay.held;
        return transport.list();
      }),
      listQuestionnaires: vi.fn(page), listMentorship: vi.fn(page), listWorkEvents: vi.fn(page),
      listAnnouncements: vi.fn(page), mutedKinds: vi.fn(transport.mutedKinds!),
    };
    const batches = (count: number) => {
      for (const route of Object.values(routes)) expect(route).toHaveBeenCalledTimes(count);
    };
    vi.useFakeTimers();
    try {
      root = createRoot(document.body.appendChild(document.createElement("div")));
      await act(async () => root!.render(createElement(StrictMode, null, createElement(ShellNotifications, {
        base: "/aplikacija", transport: { ...transport, ...routes },
      }))));
      batches(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(POLL_MS - 100);
        document.dispatchEvent(new Event("visibilitychange"));
        document.dispatchEvent(new Event("visibilitychange"));
        await vi.advanceTimersByTimeAsync(100);
      });
      batches(2);
      await act(async () => delay.release());
      // The answer did not change, so the gap doubles (OBAV-POLLING-SKRIVENA-WEB): nothing at one period, a read at two.
      await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
      batches(2);
      await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
      batches(3);
    } finally {
      act(() => root?.unmount());
      root = null;
      vi.useRealTimers();
    }
  });

  it("sends no inbox request while the tab is hidden and reads once at once on return", async () => {
    const { transport } = server(204);
    const list = vi.fn(transport.list);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    vi.useFakeTimers();
    try {
      root = createRoot(document.body.appendChild(document.createElement("div")));
      await act(async () => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport: { ...transport, list } })));
      expect(list).toHaveBeenCalledTimes(1);
      hidden.mockReturnValue(true);
      act(() => { document.dispatchEvent(new Event("visibilitychange")); });
      await act(async () => { await vi.advanceTimersByTimeAsync(60 * 60_000); });
      expect(list).toHaveBeenCalledTimes(1);
      hidden.mockReturnValue(false);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await vi.advanceTimersByTimeAsync(0); });
      expect(list).toHaveBeenCalledTimes(2);
    } finally {
      act(() => root?.unmount());
      root = null;
      vi.useRealTimers();
      hidden.mockRestore();
    }
  });

  it("starts a separate read for a new owner and ignores the former owner's late answer", async () => {
    const delay = gate();
    const { transport } = server(204);
    const list = vi.fn(transport.list).mockImplementationOnce(async () => {
      await delay.held;
      return transport.list();
    }).mockResolvedValue({ ok: true, body: { notifications: [], nextBefore: null } });
    const inbox = { ...transport, list };
    root = createRoot(document.body.appendChild(document.createElement("div")));
    const render = (owner: string) => act(async () => root!.render(createElement(ShellNotifications, {
      base: "/aplikacija", transport: inbox, owner,
    })));
    await render("p1");
    await render("p2");
    expect(list).toHaveBeenCalledTimes(2);
    await act(async () => delay.release());
    expect(document.querySelector('[aria-label="Obavijesti, nepročitanih: 1"]')).toBeNull();
  });
});

describe("ShellNotifications over the server's archive", () => {
  it("finishes an archive while hidden and verifies the change exactly once upon return", async () => {
    const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
    const url = location.href;
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const delay = gate();
    const { transport, calls } = server(204);
    const list = vi.fn(transport.list);
    try {
      dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
      await mount({ ...transport, list, archive: async (id) => {
        await delay.held;
        return transport.archive!(id);
      } });
      act(() => button("Arhiviraj").click());
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      delay.release();
      await flush();
      expect(calls).toEqual([`archive ${ID}`]);
      expect(list).toHaveBeenCalledTimes(1);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
      expect(list).toHaveBeenCalledTimes(2);
      expect(views()[4]).toBe("Arhivirano (1)");
    } finally {
      hidden.mockRestore();
      dom.reconfigure({ url });
    }
  });

  it("verifies a user archive that completes during visible idle without restarting the timer", async () => {
    const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
    const url = location.href;
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const delay = gate();
    const { transport } = server(204);
    const list = vi.fn(transport.list);
    try {
      dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
      vi.useFakeTimers();
      root = createRoot(document.body.appendChild(document.createElement("div")));
      const delayed: InboxTransport = { ...transport, list, archive: async (id) => {
        await delay.held;
        return transport.archive!(id);
      } };
      await act(async () => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport: delayed })));
      act(() => button("Obavijesti, nepročitanih: 1").click());
      await act(async () => button("Arhiviraj").click());
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      const before = list.mock.calls.length;
      await act(async () => delay.release());
      expect(list).toHaveBeenCalledTimes(before + 1);
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(list).toHaveBeenCalledTimes(before + 1);
    } finally {
      vi.useRealTimers();
      hidden.mockRestore();
      dom.reconfigure({ url });
    }
  });

  it("archives through the server, reads again on 204 and shows the line under Arhivirano", async () => {
    const { transport, calls } = server(204);
    await mount(transport);
    act(() => button("Arhiviraj").click());
    await flush();
    expect(calls).toEqual([`archive ${ID}`]);
    expect(views()[4]).toBe("Arhivirano (1)");
    expect(localStorage.length).toBe(0);
  });

  it("snoozes for one hour through the server and lists the line under Odgođeno with the time it returns", async () => {
    const { transport } = server(204);
    const sent: { id: string; until: string }[] = [];
    let until: string | null = null;
    const before = Date.now();
    await mount({
      ...transport,
      list: async () => ({ ok: true, body: { notifications: [{ ...row, archivedAt: null, snoozedUntil: until }], nextBefore: null } }),
      snooze: async (id, at) => { sent.push({ id, until: at }); until = at; return { ok: true, body: undefined }; },
    });
    act(() => button("Odgodi 1 h: Novi komentar uz rad").click());
    await flush();
    expect(sent).toHaveLength(1);
    const hour = Date.parse(sent[0]!.until) - before;
    expect(hour).toBeGreaterThanOrEqual(3_600_000 - 1000);
    expect(hour).toBeLessThan(3_600_000 + 60_000);
    expect(views()[3]).toBe("Odgođeno (1)");
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toMatch(/^Obavijest je odgođena, vraća se u \d{2}:\d{2}\.$/);
    act(() => button(/^Odgođeno/).click());
    expect(document.body.textContent).toMatch(/Vraća se u \d{2}:\d{2}/);
    expect(localStorage.length).toBe(0);
  });

  it.each([401, 404, 422, 503])("goes back to the last confirmed state when the server answers %i", async (status) => {
    const { transport } = server(status);
    await mount(transport);
    act(() => button("Arhiviraj").click());
    await flush();
    expect(views()[4]).toBe("Arhivirano");
  });

  it("keeps a muted kind on the server", async () => {
    const { transport, calls } = server(204);
    await mount(transport);
    act(() => button("Mogućnosti: Novi komentar uz rad").click());
    act(() => button("Ne prikazuj komentare").click());
    await flush();
    expect(calls).toEqual(["mute comment_posted"]);
    expect(views()[4]).toBe("Arhivirano (1)");
  });

  it("does not replace the muted kinds when the server's set cannot be read first", async () => {
    const { transport, calls } = server(204);
    await mount({ ...transport, mutedKinds: async () => ({ ok: false, status: 503 }) });
    act(() => button("Mogućnosti: Novi komentar uz rad").click());
    act(() => button("Ne prikazuj komentare").click());
    await flush();
    expect(calls).toEqual([]);
    expect(views()[4]).toBe("Arhivirano");
  });

  it("sends archive and restore of the same line one after the other", async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => { release = done; });
    const { transport } = server(204);
    await mount({
      ...transport,
      archive: async () => { order.push("archive start"); await gate; order.push("archive end"); return { ok: true, body: undefined }; },
      restore: async () => { order.push("restore"); return { ok: true, body: undefined }; },
    });
    act(() => button("Arhiviraj").click());
    act(() => button("Poništi").click());
    await flush();
    expect(order).toEqual(["archive start"]);
    release();
    await flush();
    expect(order).toEqual(["archive start", "archive end", "restore"]);
  });

  it("runs two quick changes of the muted kinds one after the other, so Poništi leaves the kind unmuted", async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => { release = done; });
    let kept: string[] = [];
    const { transport } = server(204);
    await mount({
      ...transport,
      mutedKinds: async () => { order.push("read"); return { ok: true, body: { kinds: [...kept] } }; },
      setMutedKinds: async (kinds) => {
        order.push(`put ${kinds.join(",") || "-"}`);
        if (order.filter((o) => o.startsWith("put")).length === 1) await gate;
        kept = [...kinds];
        return { ok: true, body: { kinds: kept } };
      },
    });
    order.length = 0;
    act(() => button("Mogućnosti: Novi komentar uz rad").click());
    act(() => button("Ne prikazuj komentare").click());
    act(() => button("Poništi").click());
    await flush();
    expect(order).toEqual(["read", "put comment_posted"]);
    release();
    await flush();
    expect(order).toEqual(["read", "put comment_posted", "read", "put -"]);
    expect(kept).toEqual([]);
  });

  it("keeps an archive that waits for the server when a refresh lands meanwhile, so Poništi still restores it", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => { release = done; });
    const calls: string[] = [];
    let archivedAt: string | null = null;
    const { transport } = server(204);
    await mount({
      ...transport,
      list: async () => ({ ok: true, body: { notifications: [{ ...row, archivedAt }], nextBefore: null } }),
      archive: async () => { calls.push("archive"); await gate; archivedAt = "2026-12-04T08:00:00.000Z"; return { ok: true, body: undefined }; },
      restore: async () => { calls.push("restore"); archivedAt = null; return { ok: true, body: undefined }; },
    });
    act(() => button("Arhiviraj").click());
    expect(views()[4]).toBe("Arhivirano (1)");
    // The tab becomes visible again: the list is read while the server still shows the line as not archived.
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await flush();
    expect(views()[4]).toBe("Arhivirano (1)");
    act(() => button("Poništi").click());
    release();
    await flush();
    expect(calls).toEqual(["archive", "restore"]);
    expect(views()[4]).toBe("Arhivirano");
  });

  it("does not bring an archived line back when a refresh started before the archive lands after it", async () => {
    let archivedAt: string | null = null;
    let hold: Promise<void> | null = null;
    let reads = 0;
    const { transport } = server(204);
    await mount({
      ...transport,
      list: async () => {
        reads++;
        const seen = { ...row, archivedAt };
        const wait = hold;
        hold = null;
        if (wait !== null) await wait;
        return { ok: true, body: { notifications: [seen], nextBefore: null } };
      },
      archive: async () => { archivedAt = "2026-12-04T08:00:00.000Z"; return { ok: true, body: undefined }; },
    });
    const stale = gate();
    hold = stale.held;
    // The tab becomes visible: this read sees the line before the archive and is held back.
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    act(() => button("Arhiviraj").click());
    await flush();
    expect(views()[4]).toBe("Arhivirano (1)");
    expect(reads).toBe(3); // mount, held poll, independent archive confirmation
    stale.release();
    await flush();
    expect(views()[4]).toBe("Arhivirano (1)");
  });

  it("shows the line again when both the archive and its Poništi fail, before any new read of the lists answers", async () => {
    const archiving = gate();
    let down = false;
    const { transport } = server(204);
    await mount({
      ...transport,
      // After the first read the lists do not answer, so only the model can bring the line back.
      list: () => (down ? new Promise<InboxAnswer>(() => {}) : Promise.resolve({ ok: true, body: { notifications: [row], nextBefore: null } })),
      archive: async () => { await archiving.held; return { ok: false, status: 503 }; },
      restore: async () => ({ ok: false, status: 503 }),
    });
    down = true;
    act(() => button("Arhiviraj").click());
    act(() => button("Poništi").click());
    archiving.release();
    await flush();
    expect(views()[4]).toBe("Arhivirano");
    expect(() => button("Mogućnosti: Novi komentar uz rad")).not.toThrow();
  });

  it("keeps two quick mutes of different kinds, also over a read that lands while the first PUT waits", async () => {
    const first = gate();
    let kept: string[] = [];
    let puts = 0;
    const { transport } = server(204);
    await mount({
      ...transport,
      list: async () => ({ ok: true, body: { notifications: [row, VERSION_ROW], nextBefore: null } }),
      mutedKinds: async () => ({ ok: true, body: { kinds: [...kept] } }),
      setMutedKinds: async (kinds) => {
        puts += 1;
        if (puts === 1) await first.held;
        kept = [...kinds];
        return { ok: true, body: { kinds: kept } };
      },
    }, 2);
    act(() => button("Mogućnosti: Novi komentar uz rad").click());
    act(() => button("Ne prikazuj komentare").click());
    act(() => button("Mogućnosti: Nova verzija zadatka").click());
    act(() => button("Ne prikazuj verzije").click());
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await flush();
    expect(views()[4]).toBe("Arhivirano (2)");
    first.release();
    await flush();
    expect(kept).toEqual(["comment_posted", "assignment_version"]);
    expect(views()[4]).toBe("Arhivirano (2)");
  });

  it("shows Poništi at once while the mute's PUT waits, and a failed PUT does not mute the kind afterwards", async () => {
    const first = gate();
    const puts: string[] = [];
    let kept: string[] = [];
    const { transport } = server(204);
    await mount({
      ...transport,
      mutedKinds: async () => ({ ok: true, body: { kinds: [...kept] } }),
      setMutedKinds: async (kinds): Promise<InboxAnswer> => {
        puts.push(kinds.join(",") || "-");
        if (puts.length === 1) { await first.held; return { ok: false, status: 503 }; }
        kept = [...kinds];
        return { ok: true, body: { kinds: kept } };
      },
    });
    act(() => button("Mogućnosti: Novi komentar uz rad").click());
    act(() => button("Ne prikazuj komentare").click());
    expect(views()[4]).toBe("Arhivirano (1)");
    act(() => button("Poništi").click());
    expect(views()[4]).toBe("Arhivirano");
    first.release();
    await flush();
    expect(puts).toEqual(["comment_posted", "-"]);
    expect(kept).toEqual([]);
    expect(views()[4]).toBe("Arhivirano");
  });

  it("removes the old notification keys from the browser and leaves the others", () => {
    localStorage.setItem("ductura.obavijesti.skriveno:p1", "{}");
    localStorage.setItem("ductura.obavijesti.odgodeno", "{}");
    localStorage.setItem("ductura.tema", "tamna");
    removeLegacyKeys(() => localStorage);
    expect(Object.keys(localStorage)).toEqual(["ductura.tema"]);
  });

  it("skips the cleanup when the browser refuses access to its storage", () => {
    expect(() => removeLegacyKeys(() => { throw new DOMException("blocked", "SecurityError"); })).not.toThrow();
  });
});

describe("a recorded submission that was withdrawn", () => {
  const recorded = { ...row, kind: "submission_recorded" };
  // The contract's own history: submission, its withdrawal, then a new submission.
  const [sub, wd, again] = (vectors as { route: string; name: string; response: { body: { events: unknown[] } } }[])
    .find((v) => v.route === "student.submission-history.get" && v.name === "history")!.response.body.events;
  const historyOf = (events: unknown[]) => () => async () => ({ ok: true as const, status: 200, body: { withdrawalAllowed: true, dueAt: "2099-12-20T22:59:00.000Z", events } });
  const mountWith = async (events: unknown[]) => {
    const transport: InboxTransport = { list: async () => ({ ok: true, body: { notifications: [recorded], nextBefore: null } }), markRead: async () => ({ ok: true, body: undefined }), mutedKinds: async () => ({ ok: true, body: { kinds: [] } }) };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport, owner: "p1", historyCall: historyOf(events) as never })));
    await flush();
    await flush();
    act(() => button("Obavijesti, nepročitanih: 1").click());
  };

  it("does not start history reads from a response received while staging is hidden", async () => {
    const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
    const url = location.href;
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const delay = gate();
    const historyCall = vi.fn(historyOf([sub]));
    const transport: InboxTransport = {
      ...server(204).transport,
      list: async () => {
        await delay.held;
        return { ok: true, body: { notifications: [recorded], nextBefore: null } };
      },
    };
    try {
      dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
      root = createRoot(document.body.appendChild(document.createElement("div")));
      act(() => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport, historyCall: historyCall as never })));
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      delay.release();
      await flush();
      expect(historyCall).not.toHaveBeenCalled();
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
      expect(historyCall).toHaveBeenCalledTimes(1);
    } finally {
      hidden.mockRestore();
      dom.reconfigure({ url });
    }
  });

  it("defers history reads for a failed archive rollback until the staging tab returns", async () => {
    const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
    const url = location.href;
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const delay = gate();
    const historyCall = vi.fn(historyOf([sub]));
    const transport: InboxTransport = {
      ...server(503).transport,
      list: async () => ({ ok: true, body: { notifications: [recorded], nextBefore: null } }),
      archive: async () => { await delay.held; return { ok: false, status: 503 }; },
    };
    try {
      dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
      root = createRoot(document.body.appendChild(document.createElement("div")));
      act(() => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport, historyCall: historyCall as never })));
      await flush();
      expect(historyCall).toHaveBeenCalledTimes(1);
      act(() => button("Obavijesti, nepročitanih: 1").click());
      act(() => button("Arhiviraj").click());
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      delay.release();
      await flush();
      expect(historyCall).toHaveBeenCalledTimes(1);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
      expect(historyCall).toHaveBeenCalledTimes(2);
    } finally {
      hidden.mockRestore();
      dom.reconfigure({ url });
    }
  });

  it("does not say the submission is recorded once the latest event is a withdrawal", async () => {
    await mountWith([sub, wd]);
    expect(document.body.textContent).toContain("Predaja je povučena");
    expect(document.body.textContent).not.toContain("Predaja je zabilježena");
  });

  it("still says recorded while the submission stands (and after a new submission following the withdrawal)", async () => {
    await mountWith([sub, wd, again]);
    expect(document.body.textContent).toContain("Predaja je zabilježena");
    expect(document.body.textContent).not.toContain("Predaja je povučena");
  });
});

describe("NF-N-OBAV-WEB: a teacher's bell", () => {
  const STUDENT = "b6000000-0000-4000-8000-000000000002";
  const now = new Date().toISOString().replace(/\.\d+Z$/, ".000Z");
  const w = (n: number, kind: string, over: Record<string, unknown> = {}) =>
    ({ id: `00000000-0000-4000-8000-00000000300${n}`, kind, targetId: TARGET, studentId: STUDENT, createdAt: now, readAt: null, archivedAt: null, snoozedUntil: null, ...over });
  const teacherServer = (notifications: unknown[], status = 200) => {
    const calls: string[] = [];
    let muted: string[] = [];
    const transport: InboxTransport = {
      list: async () => ({ ok: true, body: { notifications: [], nextBefore: null } }),
      listWorkEvents: async () => (status === 200 ? { ok: true, body: { notifications, nextBefore: null } } : { ok: false, status }),
      markRead: async () => ({ ok: true, body: undefined }),
      mutedKinds: async () => ({ ok: true, body: { kinds: muted } }),
      setMutedKinds: async (kinds) => { calls.push(`mute ${kinds.join(",")}`); muted = [...kinds]; return { ok: true, body: { kinds: muted } }; },
    };
    return { transport, calls };
  };

  it("shows the three lines with their links and no name the server did not send", async () => {
    const { transport } = teacherServer([w(1, "submission_received"), w(2, "revision_sent"), w(3, "mentorship_requested")]);
    await mount(transport, 3);
    const text = document.body.textContent ?? "";
    for (const line of ["Student je predao rad", "Stigla je dorada", "Novi zahtjev za mentorstvo"]) expect(text).toContain(line);
    const hrefs = [...document.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(`/aplikacija/nastavnik/zadatak/${TARGET}/predaje`);
    expect(hrefs).toContain("/aplikacija/nastavnik/radovi-uz-mentora");
    expect(text).not.toContain(STUDENT);
  });
  it("skips an unknown kind without any error line", async () => {
    const { transport } = teacherServer([w(1, "grade_published"), w(2, "revision_sent")]);
    await mount(transport, 1);
    expect(document.body.textContent).toContain("Stigla je dorada");
    expect(document.body.textContent).not.toMatch(/nisu dostupne|grešk/i);
  });
  it("a student's session (the teacher's page refused) shows no error", async () => {
    const { transport } = teacherServer([], 403);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(ShellNotifications, { base: "/aplikacija", transport, owner: "p1" })));
    await flush();
    act(() => button("Obavijesti").click());
    expect(document.body.textContent).not.toMatch(/nisu dostupne|grešk/i);
  });
  it("muting the bell's mentorship kind also mutes the teacher's request kind, on the server", async () => {
    const { transport, calls } = teacherServer([w(1, "mentorship_requested")]);
    await mount(transport, 1);
    act(() => button("Mogućnosti: Novi zahtjev za mentorstvo").click());
    act(() => button("Ne prikazuj mentorstvo").click());
    await flush();
    expect(calls).toEqual(["mute mentorship_opened,mentorship_requested"]);
  });

describe("NF-N-OBJAVA-WEB: a course announcement in the bell", () => {
  const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
  const line = { id: "00000000-0000-4000-8000-000000002009", kind: "course_announcement", targetId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0f01", courseId: COURSE, createdAt: row.createdAt, readAt: null, archivedAt: null, snoozedUntil: null };
  const transport = (read: string[]): InboxTransport => ({
    list: async () => ({ ok: true, body: { notifications: [], nextBefore: null } }),
    listAnnouncements: async () => ({ ok: true, body: { notifications: [line], nextBefore: null } }),
    markRead: async (id) => { read.push(id); return { ok: true, body: undefined }; },
    mutedKinds: async () => ({ ok: true, body: { kinds: [] } }),
  });
  it("counts the line, says what happened, leads to the course, and marks it read by the server on opening", async () => {
    const read: string[] = [];
    await mount(transport(read));
    const link = [...document.querySelectorAll("a")].find((a) => a.textContent?.includes("Nova obavijest kolegija"))!;
    expect(link.getAttribute("href")).toBe(`/aplikacija/student/moji-kolegiji/${COURSE}#objava-${line.targetId}`);
    act(() => link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await flush();
    expect(read).toEqual([line.id]);
  });
  it("a refused announcement inbox (a teacher's session) leaves the bell without an error line", async () => {
    const t = { ...transport([]), list: async (): Promise<InboxAnswer> => ({ ok: true, body: { notifications: [row], nextBefore: null } }), listAnnouncements: async (): Promise<InboxAnswer> => ({ ok: false, status: 403 }) };
    await mount(t);
    expect(document.body.textContent).not.toContain("nisu dostupne");
    expect(document.body.textContent).toContain("Novi komentar uz rad");
  });
});
});

describe("OC-28, OC-16: the bell joins the grade lines and the language", () => {
  it("reads the grades route and shows its line in the interface language", async () => {
    storeLocale(window.localStorage, "en");
    const { transport } = server(204);
    const grade = { id: "00000000-0000-4000-8000-000000002003", kind: "grade_published", targetId: TARGET, documentId: "rad-izmisljeni-1", createdAt: row.createdAt, readAt: null };
    const listGrades = vi.fn(async (): Promise<InboxAnswer> => ({ ok: true, body: { notifications: [grade], nextBefore: null } }));
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(createElement(LocaleProvider, null, createElement(ShellNotifications, { base: "/aplikacija", transport: { ...transport, listGrades }, owner: "p1" }))));
    await flush();
    act(() => button("Obavijesti, nepročitanih: 2").click());
    expect(listGrades).toHaveBeenCalled();
    expect(document.body.textContent).toContain("A grade has been published");
  });
});
