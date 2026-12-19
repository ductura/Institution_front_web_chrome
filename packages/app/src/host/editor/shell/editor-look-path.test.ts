import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { EDITOR_LOOK_HEADER, isEditorLookPath } from "./editor-look-path";
import { EDITOR_LOOK_ATTRIBUTE } from "./shell-model";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c52";

// ED-OGL-OSNOVA: the first HTML of an editor page carries the editor look, so it never paints the old one.
describe("isEditorLookPath", () => {
  it("is true for the student's work, with or without basePath and closing slash", () => {
    for (const p of [`/student/radni-prostor/${ID}`, `/student/radni-prostor/${ID}/`, `/aplikacija/student/radni-prostor/${ID}`,
      `/aplikacija/student/radni-prostor/${ID}/`]) {
      expect(isEditorLookPath(p), p).toBe(true);
    }
  });

  it("is false for every other page, also the ones below the workspace and the removed teacher-view route", () => {
    for (const p of ["/", "/student", "/student/radni-prostor", `/student/radni-prostor/${ID}/predaja`,
      `/student/radni-prostor/${ID}/kako-vidi-nastavnik`, `/aplikacija/student/radni-prostor/${ID}/kako-vidi-nastavnik/`,
      `/student/radni-prostor/${ID}/reprodukcija`, "/nastavnik", "/aplikacija/ogledni-rad"]) {
      expect(isEditorLookPath(p), p).toBe(false);
    }
  });
});

describe("server side wiring", () => {
  it("the middleware sets the header and the root layout turns it into the attribute on <html>", () => {
    const root = resolve(__dirname, "../../../../../..");
    const middleware = readFileSync(resolve(root, "src/middleware.ts"), "utf8");
    const layout = readFileSync(resolve(root, "packages/app/app/layout.tsx"), "utf8");
    expect(EDITOR_LOOK_HEADER).toBe("x-editor-look");
    expect(EDITOR_LOOK_ATTRIBUTE).toBe("data-editor-look");
    expect(middleware).toContain("isEditorLookPath(request.nextUrl.pathname)");
    expect(middleware).toContain("headers.set(EDITOR_LOOK_HEADER");
    expect(layout).toContain("get(EDITOR_LOOK_HEADER)");
    expect(layout).toContain("[EDITOR_LOOK_ATTRIBUTE]");
  });
});
