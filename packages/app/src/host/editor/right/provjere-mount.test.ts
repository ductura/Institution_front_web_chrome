// ED-41 (P2-12): Sitnice are mounted in "Provjere" of the group Pregled, under the review findings.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const group = readFileSync(join(import.meta.dirname, "PregledGroup.tsx"), "utf8");

describe("Provjere", () => {
  // Review thread: the list of checks gets the same word range as the summary, so a work outside it is listed too.
  it("shows the review findings (with the word range) and then Sitnice with the same work and checks", () => {
    expect(group).toMatch(/import \{ TextFixesPanel \} from "[./]+src\/components\/editor\/text-fixes\/TextFixesPanel"/);
    const at = group.indexOf('view === "provjere"');
    const review = group.indexOf("<ReviewPanel editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds} wordRange={wordRange ?? undefined} />", at);
    const fixes = group.indexOf("<TextFixesPanel editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds} onJump={(pos) => { jumpToBlock(editor, pos); }} />", at);
    expect(at).toBeGreaterThan(0);
    expect(review).toBeGreaterThan(at);
    expect(fixes).toBeGreaterThan(review);
  });
});
