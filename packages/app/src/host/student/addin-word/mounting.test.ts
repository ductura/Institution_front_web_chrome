import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { resolve } from "../../../routes";

// PROC-DODATAK-WORD: both screens are reachable. The assignment's notice links to the student's screen, the
// route table opens it for a student only, and its Next page mounts it; the Word pane has its own page outside
// the signed-in host, which loads Office.js with the page's nonce and mounts the pane of packages/dodatak-word.
const APP = join(import.meta.dirname, "../../../../app");

describe("the add-in screens are mounted", () => {
  it("the notice links to /student/zadatak/<id>/dokument-iz-worda", () => {
    const source = readFileSync(join(import.meta.dirname, "../notice/NoticePage.tsx"), "utf8");
    expect(source).toContain("addinWordPath(assignmentId)");
    expect(source).toContain("addin-word-link");
  });
  it("the route table opens it for a student only", () => {
    expect(resolve("/student/zadatak/a1/dokument-iz-worda", "student")).toMatchObject({ kind: "page" });
    expect(resolve("/student/zadatak/a1/dokument-iz-worda", "teacher")).not.toMatchObject({ kind: "page" });
  });
  it("the Next page renders AddinWordPage and refuses a malformed id as not found", () => {
    const page = readFileSync(join(APP, "(host)/student/zadatak/[id]/dokument-iz-worda/page.tsx"), "utf8");
    expect(page).toContain("<AddinWordPage");
    expect(page).toContain("notFound()");
  });
  it("the pane page sits outside the signed-in host and loads Office.js with the nonce", () => {
    expect(readdirSync(APP)).toContain("dodatak-word");
    const page = readFileSync(join(APP, "dodatak-word/page.tsx"), "utf8");
    expect(page).toContain("<OknoWord />");
    // The History API is kept just before Office.js and given back just after it.
    expect(page).toMatch(/__html: SAVE_HISTORY[^\n]*\n\s*<script src=\{OFFICE_JS\} nonce=\{nonce\} \/>\n\s*<script nonce=\{nonce\} dangerouslySetInnerHTML=\{\{ __html: RESTORE_HISTORY \}\}/);
  });
});
