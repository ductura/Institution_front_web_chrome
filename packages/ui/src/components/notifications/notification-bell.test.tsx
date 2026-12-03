import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { announcement, badgeText, groupEntries, groupOf, NotificationBell, type NotificationBellLabels } from "./index";
import { shortWhen } from "./notification-logic";

const labels: NotificationBellLabels = {
  button: "Obavijesti", buttonWithCount: (n) => `Obavijesti, nepročitanih: ${n}`, panel: "Popis obavijesti",
  empty: "Nema obavijesti.", unavailable: "Obavijesti nisu dostupne.", unreadMark: "Novo", changed: (n) => `Nepročitanih obavijesti: ${n}`,
  title: "Obavijesti", close: "Zatvori ploču", groups: { today: "Danas", yesterday: "Jučer", earlier: "Ranije" },
  filter: "Prikaz obavijesti", filterAll: "Sve", filterUnread: (n) => `Nepročitane (${n})`, allRead: "Sve je pročitano.",
  markAll: "Označi sve pročitanim", markOne: (text) => `Označi pročitanom: ${text}`,
};
const entry = (id: string, read: boolean) => ({ id, text: "Novi komentar na radu", when: "3. 11. 2026.", read, href: `/rad/${id}` });

describe("badgeText", () => {
  it.each([[0, ""], [-1, ""], [Number.NaN, ""], [3, "3"], [99, "99"], [100, "99+"]])("%s -> %j", (n, text) => expect(badgeText(n)).toBe(text));
});

describe("announcement", () => {
  it("is silent on first render and when nothing changed", () => {
    expect(announcement(null, 2, labels.changed)).toBe("");
    expect(announcement(2, 2, labels.changed)).toBe("");
  });
  it("says the new count when it changes", () => expect(announcement(2, 3, labels.changed)).toBe("Nepročitanih obavijesti: 3"));
});

describe("NotificationBell", () => {
  const html = (props: Partial<Parameters<typeof NotificationBell>[0]>) =>
    renderToStaticMarkup(<NotificationBell entries={[]} unread={0} status="ready" labels={labels} onOpenEntry={() => {}} {...props} />);

  it("names the button with the count and keeps a polite live region", () => {
    const out = html({ unread: 2, entries: [entry("a", false)] });
    expect(out).toContain('aria-label="Obavijesti, nepročitanih: 2"');
    expect(out).toContain('aria-live="polite" aria-atomic="true"');
    // The shell's bell must not add a second status to every page (ZEL-W10).
    expect(out).not.toContain('role="status"');
    expect(out).toContain('aria-expanded="false"');
  });
  it("uses the plain name without unread ones", () => expect(html({})).toContain('aria-label="Obavijesti"'));
  it("lists entries as links, marking unread ones with a word", () => {
    const out = html({ unread: 1, defaultOpen: true, entries: [entry("a", false), entry("b", true)] });
    expect(out).toContain('href="/rad/a"');
    expect(out.match(/Novo/g)).toHaveLength(1);
  });
  it("says so when empty or unavailable", () => {
    expect(html({ defaultOpen: true })).toContain("Nema obavijesti.");
    expect(html({ defaultOpen: true, status: "unavailable" })).toContain("Obavijesti nisu dostupne.");
  });
});

describe("groupOf (the person's day in Zagreb)", () => {
  const now = new Date("2026-11-30T10:00:00.000Z");
  it.each([
    ["2026-11-30T09:59:00.000Z", "today"],
    ["2026-11-29T23:30:00.000Z", "today"], // 00:30 on the 30th in Zagreb
    ["2026-11-29T12:00:00.000Z", "yesterday"],
    ["2026-11-28T23:00:00.000Z", "yesterday"], // 00:00 on the 29th\n    ["2026-11-28T22:59:00.000Z", "earlier"],
    ["2026-11-28T12:00:00.000Z", "earlier"],
    ["2026-10-01T12:00:00.000Z", "earlier"],
  ])("%s -> %s", (at, group) => expect(groupOf(at, now)).toBe(group));
  it("never claims an unreadable or missing instant is today", () => {
    expect(groupOf(undefined, now)).toBe("earlier");
    expect(groupOf("not a date", now)).toBe("earlier");
  });
  it("groups in the panel's order, leaves empty groups out and filters by unread", () => {
    const list = [
      { id: "a", read: true, at: "2026-11-30T09:00:00.000Z" },
      { id: "b", read: false, at: "2026-11-29T12:00:00.000Z" },
      { id: "c", read: false, at: "2026-11-01T12:00:00.000Z" },
    ];
    expect(groupEntries(list, "all", now).map((g) => [g.group, g.entries.map((e) => e.id)])).toEqual([["today", ["a"]], ["yesterday", ["b"]], ["earlier", ["c"]]]);
    expect(groupEntries(list, "unread", now).map((g) => g.group)).toEqual(["yesterday", "earlier"]);
  });
});

describe("NotificationBell panel", () => {
  const now = new Date("2026-11-30T10:00:00.000Z");
  const dated = (id: string, read: boolean, at: string, kind?: "comment") => ({ ...entry(id, read), at, kind });
  const html = (props: Partial<Parameters<typeof NotificationBell>[0]>) =>
    renderToStaticMarkup(<NotificationBell entries={[]} unread={0} status="ready" labels={labels} onOpenEntry={() => {}} now={now} {...props} />);

  it("is a closed dialog (inert) until the bell is pressed, controlled by the bell", () => {
    const out = html({});
    expect(out).toContain('role="dialog"');
    expect(out).toMatch(/aria-controls="([^"]+)"/);
    expect(out).toContain('data-open="false"');
    expect(out).toContain("inert");
  });
  it("groups the lines by day under headings and offers the choice and mark-all", () => {
    const out = html({
      defaultOpen: true, unread: 2, onMarkAll: () => {}, onMarkRead: () => {},
      entries: [dated("a", false, "2026-11-30T09:00:00.000Z", "comment"), dated("b", false, "2026-11-29T12:00:00.000Z"), dated("c", true, "2026-11-01T12:00:00.000Z")],
    });
    expect(out).toContain('data-open="true"');
    for (const word of ["Danas", "Jučer", "Ranije", "Sve", "Nepročitane (2)", "Označi sve pročitanim"]) expect(out).toContain(word);
    expect(out).toContain('aria-pressed="true"');
    // One tick per unread line, named from its text.
    expect(out.match(/Označi pročitanom: /g)).toHaveLength(2);
  });
  it("has no mark-all and no choice when there is nothing", () => {
    const out = html({ defaultOpen: true, onMarkAll: () => {} });
    expect(out).not.toContain("Označi sve pročitanim");
    expect(out).not.toContain("Prikaz obavijesti");
  });
  it("puts mark-all in the head as a named icon, before the close button, and keeps the word for an unread line (R1)", () => {
    const out = html({ defaultOpen: true, unread: 1, onMarkAll: () => {}, entries: [entry("a", false)] });
    const markAll = out.indexOf('aria-label="Označi sve pročitanim"');
    expect(markAll).toBeGreaterThan(-1);
    expect(markAll).toBeLessThan(out.indexOf('aria-label="Zatvori'));
    expect(markAll).toBeLessThan(out.indexOf("Novi komentar na radu"));
    expect(out).toContain("Novo");
  });
  it("shortens the time because the group names the day, and keeps the full one as its title (R1)", () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    expect(shortWhen("2026-11-30T08:00:00.000Z", "puni", now)).toBe("09:00");
    expect(shortWhen("2026-11-29T08:05:00.000Z", "puni", now)).toBe("09:05");
    expect(shortWhen("2026-11-21T08:00:00.000Z", "puni", now)).toBe("21. 11.");
    expect(shortWhen("2025-11-21T08:00:00.000Z", "puni", now)).toBe("21. 11. 2025.");
    expect(shortWhen(undefined, "puni", now)).toBe("puni");
    expect(shortWhen("nije datum", "puni", now)).toBe("puni");
    const out = html({ defaultOpen: true, now, entries: [{ ...entry("a", true), at: "2026-11-30T08:00:00.000Z" }] });
    expect(out).toContain('title="3. 11. 2026."');
    expect(out).toContain(">09:00</time>");
  });
  it("is 340 px wide and the page makes exactly that room plus the 8 px edge (R1)", () => {
    const css = readFileSync(new URL("./NotificationBell.module.css", import.meta.url), "utf8");
    const shell = readFileSync(new URL("../side-shell/SideShell.module.css", import.meta.url), "utf8");
    expect(css).toContain("width: min(340px, calc(100vw - 16px));");
    expect(shell).toContain("padding-inline-end: 348px;");
  });
});