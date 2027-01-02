// @vitest-environment jsdom
import { act, createElement as h, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { LOCALE_KEY } from "../../../i18n/interface-locale";
import HostNotice from "../enrol/HostNotice";
import AidNote from "./AidNote";
import { fakeStatementPort } from "./fake-port";
import { accessibilityAidNoteEn } from "./messages.en";
import { accessibilityAidNote } from "./messages.hr";
import StudentStatement from "./StudentStatement";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const assignmentId = "00000000-0000-4000-8000-000000000001";
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
beforeEach(() => { document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

it.each(["prohibited", "partially_allowed", "encouraged"])("explains accessibility beside the %s rule outside the confirmation", (aiPolicy) => {
  const view: ComponentProps<typeof HostNotice>["view"] = {
    assignmentId, versionNo: 1, templateVersion: 3, title: "Ogledni zadatak", instructions: "Upute.",
    workType: "essay", evidenceProfile: "basic", opensAt: "2020-01-01T00:00:00.000Z", dueAt: "2099-01-01T00:00:00.000Z",
    aiPolicy, aiPurposes: aiPolicy === "prohibited" ? [] : ["proofreading"], wordMin: null, wordMax: null, acknowledgedAt: null,
  };
  act(() => root.render(h(HostNotice, { view, timing: "open", editorHref: "/x", backHref: "/y", onReload() {}, onOpenWork() {} })));
  const note = host.querySelector('section[aria-labelledby="alati"] [role="note"]');
  expect(note?.textContent).toBe(accessibilityAidNote);
  expect(note?.textContent).toMatch(/čitača zaslona, diktiranja.*ne stvaraju novi sadržaj.*generativne umjetne inteligencije/);
  expect(host.querySelector("form")?.textContent).not.toContain(accessibilityAidNote);
  expect(host.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(false);
});

it.each([false, true])("keeps the explanation separate from the server's statement (submitted %s)", async (submitted) => {
  const port = fakeStatementPort(submitted);
  const read = await port.read(assignmentId);
  if (read.kind !== "ready") throw new Error(read.kind);
  act(() => root.render(h(StudentStatement, { assignmentId, port, read, onReload() {}, onSignIn() {} })));
  const note = host.querySelector('section[aria-labelledby="statement-h"] [role="note"]');
  expect(note?.textContent).toBe(accessibilityAidNote);
  expect(note?.previousElementSibling?.textContent).toBe(read.statementText);
  expect(port.saved).toEqual([]);
  expect(port.toolLists).toEqual([]);
  expect(port.attached).toEqual([]);
});

it("names screen readers and dictation as aids, in both languages", () => {
  expect(accessibilityAidNote).toMatch(/čitača zaslona, diktiranja.*ne smatra se/);
  expect(accessibilityAidNoteEn).toMatch(/screen reader, dictation.*is not use of generative/);
});

it.each([["hr", [accessibilityAidNote]], ["en", [accessibilityAidNote, accessibilityAidNoteEn]]])("shows the sentence in the languages of the %s interface", (locale, notes) => {
  window.localStorage.setItem(LOCALE_KEY, locale as string);
  try {
    act(() => root.render(h(LocaleProvider, null, h(AidNote))));
    expect([...host.querySelectorAll('[role="note"]')].map((note) => note.textContent)).toEqual(notes);
  } finally {
    window.localStorage.removeItem(LOCALE_KEY);
  }
});
