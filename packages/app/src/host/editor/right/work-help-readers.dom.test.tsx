// @vitest-environment jsdom
// IDE-R17: a choice saved for one work holds in "Upute" (mounted late, as in the drawer) and in the chapter's list.
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { helpLevelLine, useEditorHelp } from "../../../../../../src/components/editor/help/EditorHelp";
import { workHelpKey } from "../../../../../../src/components/editor/help/preferences";
import { useChapterFixes, type ChapterFix } from "../left/chapter-fixes";
import { UputeGroup } from "./UputeGroup";

vi.mock("../../../../../../src/client/text-check-config.ts", () => ({ fetchTextCheckConfig: () => new Promise(() => {}) }));
vi.mock("../../../../../../src/components/editor/review/use-checks", () => ({ useChecks: () => undefined }));

const host = document.createElement("div");
const root = createRoot(host);
let editor: Editor;
let fixes: readonly ChapterFix[] = [];
function Page({ upute }: { upute: boolean }) {
  useEditorHelp("s", "d");
  return upute ? <UputeGroup editor={null} assignmentId="a" documentId="d" task={null} /> : <Fixes />;
}
function Fixes() {
  fixes = useChapterFixes(editor, "a", 0, true);
  return null;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Uvod" }] },
      { type: "paragraph", content: [{ type: "text", text: "Vidi XYZ u tekstu." }] },
    ] } });
});
afterEach(() => {
  act(() => root.render(null));
  editor.destroy();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("shows the work's level in Upute that mounts after the settings were loaded", () => {
  localStorage.setItem(workHelpKey("s", "d")!, JSON.stringify({ enabled: [], level: "custom" }));
  act(() => root.render(<Page upute={false} />));
  act(() => root.render(<Page upute />));
  expect(host.textContent).toContain(helpLevelLine("custom"));
});

it("lists no hint the work has turned off", () => {
  act(() => root.render(<Page upute={false} />));
  expect(fixes.length).toBeGreaterThan(0);
  act(() => root.render(null));
  localStorage.setItem(workHelpKey("s", "d")!, JSON.stringify({ enabled: [], level: "custom" }));
  act(() => root.render(<Page upute={false} />));
  expect(fixes).toEqual([]);
});
