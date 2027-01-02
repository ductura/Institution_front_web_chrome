// ED-41 (P2-12): Sitnice are mounted in "Provjere" of the group Pregled, under the review findings.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const group = readFileSync(join(import.meta.dirname, "PregledGroup.tsx"), "utf8");

describe("Provjere", () => {
  it("loads detailed checks only inside the open Provjere view", () => {
    const start = group.indexOf('{view === "provjere" &&');
    const end = group.indexOf("</Suspense>", start);
    const windowAt = group.indexOf("{more &&");
    expect(windowAt).toBeGreaterThan(0);
    expect(start).toBeGreaterThan(windowAt);
    expect(end).toBeGreaterThan(start);
    const view = group.slice(start, end);
    expect(view).toContain('<Suspense fallback={<p role="status">');
    const imports = group.split("\n").filter((line) => line.includes("lazy(() => import("));
    for (const file of ["ReviewPanel", "TextFixesPanel", "QuoteReviewCard", "LektaDocxCheck", "OwnSourcesCheck"]) {
      expect(imports.some((line) => line.includes(`/${file}")`))).toBe(true);
      expect(group).not.toContain(`/${file}";`);
    }
    expect(view).toContain("{assignmentId !== undefined && <QuoteCheck");
    expect(view).toContain("<OwnSourcesCheck editor={editor} doc={snapshot.doc}");
    expect(view).toContain("{!personal && <LektaDocxCheckLive");
  });

  // Review thread: the list of checks gets the same word range as the summary, so a work outside it is listed too.
  it("shows the review findings (with the word range) and then Sitnice with the same work and checks", () => {
    const at = group.indexOf('{view === "provjere" &&');
    const review = group.indexOf("<ReviewPanel editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds} wordRange={wordRange ?? undefined} abstractMax={abstractMax} beforeJump={toSheet} onOpenFinding={() => { requestPanel(\"review\"); requestPregledView(\"provjere\"); }} />", at);
    const fixes = group.indexOf("<ReviewFixes editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds} personal={personal} commitPersonal={commitPersonal} />", at);
    expect(at).toBeGreaterThan(0);
    expect(review).toBeGreaterThan(at);
    expect(fixes).toBeGreaterThan(review);
    expect(group).toContain("personal ? commitPersonal : commitFixWithPoint(editor, documentId, isolated)");
    expect(group).toContain("<TextFixesPanel editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds}");
    expect(group).toContain("commitFix={commitFix} onJump={(pos) => { jumpToBlock(editor, pos); }}");
  });
});
