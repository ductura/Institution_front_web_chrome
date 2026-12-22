// @vitest-environment jsdom
// ED-CIJELI D34: the round review dialog shows the caller's counts, and "nedostupno" for what it cannot give.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { ComparisonApi } from "./comparison-read";
import { SubmissionComparisonDialogs } from "./SubmissionComparisonDialogs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dialog = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void };
dialog.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
dialog.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
const client = (async () => ({ ok: false, status: 404 })) as unknown as ComparisonApi;
let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => { act(() => root?.unmount()); host?.remove(); });

const render = async (round: Parameters<typeof SubmissionComparisonDialogs>[0]["round"]) => {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root!.render(h(SubmissionComparisonDialogs, { mode: "round", onClose: () => undefined, onCompare: () => undefined, client, documentId: "izmisljeni-rad", replayHref: "#", round })));
  for (let i = 0; i < 4; i++) await act(async () => { await Promise.resolve(); });
};

it("says nedostupno for every section without a summary", async () => {
  await render({ number: 2 });
  const text = document.body.textContent ?? "";
  expect(text).toContain("Pregled runde 2");
  expect(text.match(/Ovaj podatak trenutačno nije dostupan\./g)).toHaveLength(3);
  expect(text).not.toContain("Vrati na doradu");
});

it("draws the given counts and the send-back action", async () => {
  await render({ number: 3, sendBack: () => undefined, summary: {
    comments: { done: 4, open: 2, answered: 1, student: 0 }, flags: [{ count: 2, text: "mjesta su označena za provjeru" }], origin: { unknownPct: 7, aiPct: 0 } } });
  const text = document.body.textContent ?? "";
  expect(text).toContain("riješeno");
  expect(text).toContain("mjesta su označena za provjeru");
  expect(text).toContain("7 %");
  expect(text).toContain("Vrati na doradu");
  expect(text).not.toContain("pitanja koja je otvorio student");
});

it("keeps a single sheet outside the drawer and restores focus when switching to submissions", async () => {
  await render({ number: 2 });
  const sheet = document.querySelector("dialog[open]")!;
  expect(sheet.closest("[data-editor-look]")).toBeTruthy();
  expect(host!.contains(sheet)).toBe(false);
  await act(async () => root!.render(h(SubmissionComparisonDialogs, {
    mode: "submissions", onClose: () => undefined, onCompare: () => undefined, client, documentId: "izmisljeni-rad", replayHref: "#",
  })));
  expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
  expect(sheet.textContent).toContain("Usporedi predaje");
  expect(document.activeElement).toBe(sheet.querySelector("header button"));
});
