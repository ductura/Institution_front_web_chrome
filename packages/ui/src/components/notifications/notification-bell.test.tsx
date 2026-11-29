import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { announcement, badgeText, NotificationBell, type NotificationBellLabels } from "./index";

const labels: NotificationBellLabels = {
  button: "Obavijesti", buttonWithCount: (n) => `Obavijesti, nepročitanih: ${n}`, panel: "Popis obavijesti",
  empty: "Nema obavijesti.", unavailable: "Obavijesti nisu dostupne.", unreadMark: "Novo", changed: (n) => `Nepročitanih obavijesti: ${n}`,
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

describe("VIZ-POLIR-1: the badge is readable in both themes (Figma L-01, gold)", () => {
  it("draws the count in accent-ink on accent, 4.5:1 or more light and dark", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("./NotificationBell.module.css", import.meta.url), "utf8");
    const badge = css.slice(css.indexOf(".badge {")).split("}")[0]!;
    expect(badge).toMatch(/background:\s*var\(--accent\)/);
    expect(badge).toMatch(/color:\s*var\(--accent-ink\)/);
    const globals = readFileSync(new URL("../../tokens/globals.css", import.meta.url), "utf8");
    const hex = (block: string, name: string) => block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))![1]!;
    const lum = (h: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };
    const blocks = [...globals.matchAll(/\{([^}]*--accent-ink:[^}]*)\}/g)].map((m) => m[1]!);
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const block of blocks) expect(ratio(hex(block, "--accent"), hex(block, "--accent-ink"))).toBeGreaterThanOrEqual(4.5);
  });
});
