// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { ReplaySender, ReplaySenders } from "@/client/replay-senders";
import { SenderFilter } from "./SenderFilter";
import { senderFilterMessages as m } from "./sender-filter.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
beforeEach(() => { root = createRoot(document.body.appendChild(document.createElement("div"))); });
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

const ana = { givenName: "Ana", familyName: "Žutić" };
const iva = { givenName: "Iva", familyName: "Anić" };
const unknown = { givenName: null, familyName: null };
const minute = "2026-01-03T08:13:00.000Z";
function mapping(...names: ReplaySender["name"][]): ReplaySenders {
  const senders = names.map((name, i) => ({ name, session: i + 1, startedAt: minute, endedAt: minute }));
  return { notice: "not_authorship_evidence", senderAt: segment => senders[segment] ?? null };
}

type Player = Extract<ReplayPlayer, { ok: true }>;
function record(...segments: number[]): Player {
  const changes = segments.map((segment, i): ReplayPlayerChange => ({
    index: i + 1, kind: "insert", source: "editor", blockIds: [], segment,
    ...(i === 0 && { suggestion: { authorRole: "teacher", beforeRevision: 0 } }),
  }));
  const unread = () => { throw new Error("never inspect text"); };
  return { ok: true, end: "complete", total: changes.length, entries: changes.map(change => ({ entry: "change", change })),
    documentAt: unread, documentBefore: unread, paragraphHistory: unread };
}

const select = () => document.querySelector("select")!;
const labels = () => Array.from(select().options, o => o.text);
const pick = (label: string) => act(() => {
  select().value = label;
  select().dispatchEvent(new Event("change", { bubbles: true }));
});
const click = (text: string) => {
  const button = [...document.querySelectorAll("button")].find(b => b.textContent === text)!;
  act(() => button.click());
  return button;
};
const shown = (n: number) => n;

it("navigates A–B–A even across sessions, describes acceptance, and never opens beyond an end", () => {
  const onOpen = vi.fn();
  const senders = mapping(ana, iva, ana, { givenName: "Outside", familyName: "Record" });
  act(() => root.render(h(SenderFilter, { player: record(0, 1, 2), senders, shownOf: shown, onOpen })));
  expect(labels()).toEqual([m.choose, "Iva Anić", "Ana Žutić"]);
  expect(select().labels?.[0]?.textContent).toBe(m.label);
  expect(document.getElementById(select().getAttribute("aria-describedby")!)?.textContent).toBe(m.notice);
  pick("Ana Žutić");
  expect(document.querySelector("[role=status]")?.textContent).toBe(m.suggestion);
  expect(click(m.previous).getAttribute("aria-disabled")).toBe("true");
  const opener = click(m.first);
  expect(onOpen).toHaveBeenLastCalledWith(opener, 1);
  click(m.next);
  expect(document.querySelector("[role=status]")?.textContent).toBe(m.kind.insert);
  click(m.next);
  click(m.previous);
  pick("Iva Anić");
  click(m.first);
  expect(onOpen.mock.calls.map(call => call[1])).toEqual([1, 3, 1, 2]);
  expect(document.body.innerHTML).not.toMatch(/Outside|2026|session|segment/u);
});

it("omits a mixed group, collapses one person's steps and navigates to shown indices", () => {
  const onOpen = vi.fn();
  const shownOf = (n: number) => [0, 1, 1, 2, 2, 3][n]!;
  act(() => root.render(h(SenderFilter, { player: record(0, 1, 2, 3, 4), senders: mapping(ana, iva, ana, ana, iva), shownOf, onOpen })));
  expect(document.body.textContent).toContain(m.limited);
  pick("Ana Žutić");
  click(m.first);
  click(m.next);
  pick("Iva Anić");
  click(m.first);
  expect(onOpen.mock.calls.map(call => call[1])).toEqual([2, 3]);
});

it("never guesses between namesakes or labels an unnamed account", () => {
  const other = { givenName: "Maja", familyName: "Marić" };
  const names = [ana, { givenName: " ANA ", familyName: "Žutić" }, unknown, iva, other];
  act(() => root.render(h(SenderFilter, { player: record(0, 1, 2, 3, 4), senders: mapping(...names), shownOf: shown, onOpen: vi.fn() })));
  expect(labels()).toEqual([m.choose, "Iva Anić", "Maja Marić"]);
  expect(document.body.textContent).not.toContain("Žutić");
});

it("resets on a fresh player or mapping and hides incomplete, missing and single-person readings", () => {
  const render = (player: Player, senders: ReplaySenders | null) =>
    act(() => root.render(h(SenderFilter, { player, senders, shownOf: shown, onOpen: vi.fn() })));
  const player = record(0, 1);
  const senders = mapping(ana, iva);
  render(player, senders);
  pick("Ana Žutić");
  render(record(0, 1), senders);
  expect(select().value).toBe("");
  render(player, senders);
  pick("Iva Anić");
  render(player, mapping(ana, iva));
  expect(select().value).toBe("");
  for (const map of [null, mapping(ana), mapping(ana, ana), mapping(ana, unknown)]) {
    render(player, map);
    expect(document.body.textContent).toBe("");
  }
  render({ ...player, end: "stopped" }, senders);
  expect(document.body.textContent).toBe("");
});
