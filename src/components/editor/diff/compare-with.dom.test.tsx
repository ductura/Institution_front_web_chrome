// @vitest-environment jsdom
// EDI-R13 (decision 2160): the work history dialog compares through one menu "Usporedi s …" of the older sent
// versions against the newest sent one, never the two menus Od/Do. Versions and texts are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import type { ComparisonApi } from "./comparison-read";
import { comparisonHr as t } from "./messages.hr";
import { VersionComparison } from "./VersionComparison";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const savedMinute = "2026-11-20T10:00:00.000Z";
const sent = (revision: number) => ({ kind: "submission", revision, savedMinute, afterDeadline: false });
const asked: string[] = [];
const client = (async (id: string, input: { query?: { from: string; to: string } }) => {
  if (id === "work.versions.get") {
    return { ok: true, body: { versions: [sent(9), { kind: "checkpoint", revision: 8, savedMinute }, sent(5), sent(2)], nextBeforeRevision: null } };
  }
  const { from, to } = input.query!;
  asked.push(`${from}-${to}`);
  return { ok: true, body: { from: Number(from), to: Number(to), blocks: [{ kind: "paragraph", change: "added", text: "Ogledni dodatak." }] } };
}) as unknown as ComparisonApi;

let root: Root | undefined;
let host: HTMLElement;
beforeEach(() => { asked.length = 0; host = document.createElement("div"); document.body.append(host); });
afterEach(() => { act(() => root?.unmount()); root = undefined; host.remove(); });

const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); }); };
const labels = () => [...host.querySelectorAll("label")].map((l) => l.textContent);

it("offers one menu of the older sent versions and compares each with the newest", async () => {
  root = createRoot(host);
  act(() => root!.render(h(VersionComparison, { mode: "with", client, documentId: "izmisljeni-rad", replayHref: "#" })));
  await settle();

  expect(host.querySelectorAll("select")).toHaveLength(1);
  expect(labels()).toContain(t.compareWith);
  expect(labels()).not.toContain(t.from);
  expect(labels()).not.toContain(t.to);
  const menu = host.querySelector("select")!;
  expect([...menu.options].map((o) => Number(o.value))).toEqual([5, 2]);
  expect([...menu.options].map((o) => o.text.slice(0, 2))).toEqual(["V5", "V2"]);
  expect(asked).toEqual(["5-9"]);

  menu.value = "2";
  await act(async () => { menu.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle();
  expect(asked).toEqual(["5-9", "2-9"]);
});

it("keeps the two menus Od/Do on the comparison page", async () => {
  root = createRoot(host);
  act(() => root!.render(h(VersionComparison, { client, documentId: "izmisljeni-rad", replayHref: "#" })));
  await settle();
  expect(labels()).toEqual(expect.arrayContaining([t.from, t.to]));
  expect(labels()).not.toContain(t.compareWith);
});
