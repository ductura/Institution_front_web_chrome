import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { announcement, badgeText, bundleEntries, daysUntil, groupEntries, groupOf, NotificationBell, type NotificationBellLabels } from "./index";

const labels: NotificationBellLabels = {
  button: "Obavijesti", buttonWithCount: (n) => `Obavijesti, nepročitanih: ${n}`, panel: "Popis obavijesti",
  empty: "Nema obavijesti.", unavailable: "Obavijesti nisu dostupne.", unreadMark: "Novo", changed: (n) => `Nepročitanih obavijesti: ${n}`,
  title: "Obavijesti", close: "Zatvori ploču", groups: { today: "Danas", yesterday: "Jučer", earlier: "Ranije" },
  filter: "Prikaz obavijesti", filterAll: "Sve", filterUnread: (n) => `Nepročitane (${n})`, allRead: "Sve je pročitano.",
  markAll: "Označi sve pročitanim", markOne: (text) => `Označi pročitanom: ${text}`,
  loading: "Učitavanje obavijesti", settings: "Postavke obavijesti", kindFilter: "Vrsta obavijesti", kindAll: "Sve",
  kinds: { assignment: "Verzije", deadline: "Rokovi", comment: "Komentari", submission: "Predaje", course: "Kolegiji", questionnaire: "Upitnici" },
  count: (n) => `${n} obavijesti`, showRest: (n) => `Prikaži još ${n}`, hideRest: "Sakrij",
  dueIn: (days) => (days === 0 ? "Rok je danas" : `Još ${days} dana`), toastClose: "Zatvori",
  popOut: "Proširi na cijelu stranicu", popIn: "Vrati u bočnu ploču", more: (text) => `Mogućnosti: ${text}`, hideOne: "Sakrij ovu obavijest",
  muteKind: {
    assignment: "Ne prikazuj verzije", deadline: "Ne prikazuj rokove", comment: "Ne prikazuj komentare",
    submission: "Ne prikazuj predaje", course: "Ne prikazuj kolegije", questionnaire: "Ne prikazuj upitnike",
  },
  restore: "Ponovno prikaži", hiddenCount: (n) => `Skriveno: ${n}`,
  filterRead: "Pročitane", filterArchived: (n) => `Arhivirano (${n})`, noneRead: "Nema pročitanih obavijesti.", noneArchived: "Nema arhiviranih obavijesti.",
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
    expect(groupEntries(list, "read", now).map((g) => g.group)).toEqual(["today"]);
  });
});

describe("NotificationBell panel", () => {
  const now = new Date("2026-11-30T10:00:00.000Z");
  const dated = (id: string, read: boolean, at: string, kind?: "comment" | "submission") => ({ ...entry(id, read), at, kind });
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
      entries: [dated("a", false, "2026-11-30T09:00:00.000Z", "comment"), dated("b", false, "2026-11-29T12:00:00.000Z", "submission"), dated("c", true, "2026-11-01T12:00:00.000Z")],
    });
    expect(out).toContain('data-open="true"');
    for (const word of ["Danas", "Jučer", "Ranije", "Sve", "Nepročitane (2)", "Pročitane", "Arhivirano (0)", "Označi sve pročitanim"]) expect(out).toContain(word);
    expect(out).toContain('aria-label="Prikaz obavijesti"');
    expect(out).toContain('aria-pressed="true"');
    // One tick per unread line, named from its text.
    expect(out.match(/aria-label="Označi pročitanom: /g)).toHaveLength(2);
  });
  it("draws each kind in two tones like the rail, with the time in the row under the text", () => {
    const out = html({ defaultOpen: true, unread: 1, entries: [dated("a", false, "2026-11-30T09:00:00.000Z", "comment"), dated("b", true, "2026-11-01T12:00:00.000Z")] });
    expect(out).toContain('data-art="comment"');
    expect(out).toContain('data-art="bell"');
    // The time comes after the text, in the same row as the word for an unread line.
    expect(out.indexOf("Novi komentar na radu")).toBeLessThan(out.indexOf("<time"));
    expect(out.indexOf("<time")).toBeLessThan(out.indexOf("Novo<"));
  });
  it("has no mark-all and no choice when there is nothing", () => {
    const out = html({ defaultOpen: true, onMarkAll: () => {} });
    expect(out).not.toContain("Označi sve pročitanim");
    expect(out).not.toContain("Prikaz obavijesti");
  });
});
describe("bundleEntries (one card per thing)", () => {
  it("puts the lines of the same kind and link together in order, read only when all are", () => {
    const list = [
      { id: "a", read: false, href: "/rad/1", kind: "comment" },
      { id: "b", read: true, href: "/rad/2", kind: "comment" },
      { id: "c", read: true, href: "/rad/1", kind: "comment" },
      { id: "d", read: true, href: "/rad/1", kind: "submission" },
    ];
    const out = bundleEntries(list);
    expect(out.map((b) => [b.head.id, b.rest.map((e) => e.id), b.read])).toEqual([["a", ["c"], false], ["b", [], true], ["d", [], true]]);
  });
});

describe("daysUntil (days to a deadline in Zagreb)", () => {
  const now = new Date("2026-11-30T22:30:00.000Z"); // 23:30 on the 30th in Zagreb
  it.each([
    ["2026-11-30T22:50:00.000Z", 0],
    ["2026-11-30T23:30:00.000Z", 1], // 00:30 on 1 December
    ["2026-12-05T10:00:00.000Z", 5],
    ["2026-11-29T10:00:00.000Z", -1],
  ])("%s -> %s", (due, days) => expect(daysUntil(due, now)).toBe(days));
  it("has no number without a readable deadline", () => {
    expect(daysUntil(undefined, now)).toBeNull();
    expect(daysUntil("not a date", now)).toBeNull();
  });
});

describe("NotificationBell additions (Daniel 3. 12.)", () => {
  const now = new Date("2026-11-30T10:00:00.000Z");
  const line = (id: string, read: boolean, kind: "comment" | "deadline" | "submission", href = `/rad/${id}`, extra = {}) =>
    ({ id, text: `Obavijest ${id}`, when: "30. 11. 2026.", read, href, kind, at: "2026-11-30T09:00:00.000Z", ...extra });
  const html = (props: Partial<Parameters<typeof NotificationBell>[0]>) =>
    renderToStaticMarkup(<NotificationBell entries={[]} unread={0} status="ready" labels={labels} onOpenEntry={() => {}} now={now} defaultOpen {...props} />);

  it("shows grey cards and says it is loading, not that there is nothing", () => {
    const out = html({ status: "loading" });
    expect(out).toContain("Učitavanje obavijesti");
    expect(out).not.toContain("Nema obavijesti.");
  });
  it("offers kind chips only when the list has two kinds or more", () => {
    expect(html({ entries: [line("a", false, "comment"), line("b", false, "comment")], unread: 2 })).not.toContain("Vrsta obavijesti");
    const out = html({ entries: [line("a", false, "comment"), line("b", true, "submission")], unread: 1 });
    expect(out).toContain('aria-label="Vrsta obavijesti"');
    for (const word of ["Komentari", "Predaje"]) expect(out).toContain(word);
    expect(out).not.toContain("Rokovi");
  });
  it("links the gear to the settings when given", () => {
    expect(html({ settingsHref: "/profil#postavke-obavijesti" })).toContain('href="/profil#postavke-obavijesti"');
    expect(html({})).not.toContain("Postavke obavijesti");
  });
  it("opens the settings in a window over the panel when they are given, instead of leading away", () => {
    const out = html({ settingsHref: "/profil#postavke-obavijesti", settings: <p>Obrazac</p> });
    expect(out).not.toContain('href="/profil#postavke-obavijesti"');
    expect(out).toMatch(/<button[^>]*aria-label="Postavke obavijesti"[^>]*aria-haspopup="dialog" aria-expanded="false"/);
    expect(out).not.toContain("Obrazac");
  });
  it("names its keyboard shortcut on the bell", () => {
    expect(html({})).toMatch(/<button[^>]*aria-keyshortcuts="Alt\+N"/);
  });
  it("draws one card for lines about the same work, with the number and the rest folded", () => {
    const out = html({ entries: [line("a", false, "comment", "/rad/1"), line("b", false, "comment", "/rad/1"), line("c", false, "comment", "/rad/1")], unread: 3 });
    expect(out).toContain("3 obavijesti");
    expect(out).toContain("Prikaži još 2");
    expect(out).toContain('aria-expanded="false"');
  });
  it("offers the window and, for each line, a menu named from its text", () => {
    const out = html({ entries: [line("a", false, "comment"), line("b", true, "submission")], unread: 1 });
    expect(out).toContain('aria-label="Proširi na cijelu stranicu"');
    expect(out).toContain('aria-label="Mogućnosti: Obavijest a"');
    expect(out).toContain('aria-label="Mogućnosti: Obavijest b"');
    // In the side panel a kind tab names itself in its tip too.
    expect(out).toContain('title="Komentari"');
  });
  it("shows the kinds as tabs with the unread count above the word", () => {
    const out = html({ entries: [line("a", false, "comment"), line("b", false, "comment"), line("c", true, "submission")], unread: 2 });
    expect(out).toMatch(/Komentari<\/span><sup[^>]*>2<\/sup>/);
    expect(out).not.toMatch(/Predaje<\/span><sup/);
  });
  it("counts the days to an unread reminder's deadline", () => {
    const out = html({ entries: [line("a", false, "deadline", "/z/1", { due: "2026-12-03T10:00:00.000Z" })], unread: 1 });
    expect(out).toContain("Još 3 dana");
  });
});
