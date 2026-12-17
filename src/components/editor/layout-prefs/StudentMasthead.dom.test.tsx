// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { revisionZeroDocumentV4 } from "@/domain/document/revision-zero";
import { canonicalToTiptapV4, createEditorExtensionsV4, V4_CORE_EXTENSIONS } from "@/editor";
import { applyCover } from "../pages/cover-v4";
import { StudentMasthead } from "./StudentMasthead";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps the title in place and shows only the open work's saved cover details", () => {
  const host = document.createElement("article");
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensionsV4(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(revisionZeroDocumentV4()),
  });
  const show = (sheet?: Editor) => act(() => root.render(<StudentMasthead editor={sheet} title="Izmišljeni seminar" />));
  const line = () => host.querySelector("[data-work-cover]")?.textContent;
  const place = () => host.querySelector("[data-work-place]")?.textContent;
  try {
    show();
    const heading = host.querySelector(":scope > h1");
    expect(heading?.textContent).toBe("Izmišljeni seminar");
    expect(line()).toBeUndefined();
    show(editor);
    expect(line()).toBeUndefined();
    act(() => { applyCover(editor, { study: "Izmišljeni studij", place: "Split", date: "lipanj 2027." }); });
    expect(line()).toBe("Izmišljeni studij, lipanj 2027.");
    expect(place()).toBe("Split");
    expect(host.querySelector(":scope > h1")).toBe(heading);
    show();
    expect(line()).toBeUndefined();
    show(editor);
    expect(line()).toBe("Izmišljeni studij, lipanj 2027.");
    expect(place()).toBe("Split");
    act(() => { applyCover(editor, { study: "", place: "", date: "lipanj 2027." }); });
    expect(line()).toBe("lipanj 2027.");
    expect(place()).toBeUndefined();
    act(() => { applyCover(editor, { study: "", place: "", date: "" }); });
    expect(line()).toBeUndefined();
  } finally {
    act(() => root.unmount());
    editor.destroy();
  }
});

it("draws the sample's cover block: kind, title, then author and faculty (or course) with no separator dots", () => {
  const host = document.createElement("article");
  const root = createRoot(host);
  const spans = () => [...host.querySelectorAll(":scope > div:last-of-type > span")].map((s) => s.textContent);
  try {
    act(() => root.render(<StudentMasthead title="Naslov rada" kind="Seminarski rad" author="Ana Horvat" institution="Fakultet" course="Kolegij" />));
    expect(host.querySelector(":scope > div:first-child > span")?.textContent).toBe("Seminarski rad");
    expect(host.querySelector(":scope > h1[data-work-title]")?.textContent).toBe("Naslov rada");
    expect(spans()).toEqual(["Ana Horvat", "Fakultet"]);
    expect(host.textContent).not.toContain("\u00b7");
    act(() => root.render(<StudentMasthead title="Naslov rada" course="Kolegij" />));
    expect(spans()).toEqual(["Kolegij"]);
    expect(host.querySelector(":scope > div:first-child > span")?.textContent).toBeTruthy();
  } finally {
    act(() => root.unmount());
  }
});

it("styles the byline with a gap only: the stylesheet draws no dot between its spans", () => {
  const css = readFileSync(join(__dirname, "StudentManuscript.module.css"), "utf8");
  expect(css).not.toMatch(/\.byline span \+ span::before/);
});