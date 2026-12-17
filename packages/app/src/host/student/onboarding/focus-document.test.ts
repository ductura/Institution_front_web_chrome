// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";

import { focusDocument } from "./focus-document";

afterEach(() => { document.body.innerHTML = ""; });

it("puts the focus and the caret at the start of the sheet when the caret was elsewhere", () => {
  document.body.innerHTML = '<button id="help">Pomoć</button><div class="ProseMirror" contenteditable="true"><p>Prvi odlomak</p></div>';
  document.getElementById("help")?.focus();
  expect(focusDocument()).toBe(true);
  const sheet = document.querySelector(".ProseMirror");
  expect(document.activeElement).toBe(sheet);
  const range = window.getSelection()?.getRangeAt(0);
  expect(range?.collapsed).toBe(true);
  expect(sheet?.contains(range?.startContainer ?? null)).toBe(true);
});

it("keeps the caret where it was inside the text", () => {
  document.body.innerHTML = '<div class="ProseMirror" contenteditable="true"><p id="p">Prvi odlomak</p></div>';
  const text = document.getElementById("p")?.firstChild as Text;
  const range = document.createRange();
  range.setStart(text, 5);
  range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  focusDocument();
  expect(window.getSelection()?.getRangeAt(0).startOffset).toBe(5);
});

it("reports false without a sheet", () => {
  expect(focusDocument()).toBe(false);
});
