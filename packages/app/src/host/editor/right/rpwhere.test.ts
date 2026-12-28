// ED-CIJELI §1.11 (prototype editor.css `.rpwhere`): under "Ovo poglavlje / Cijeli rad" the group Pregled says which chapter
// the lists follow, and the shell's CSS draws it as two lines at most. Source-level, like the other mount checks of this group.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const group = readFileSync(join(import.meta.dirname, "PregledGroup.tsx"), "utf8");
const css = readFileSync(join(import.meta.dirname, "../shell/prototype-look.css"), "utf8");

describe(".rpwhere", () => {
  it("names the chapter under the cursor only while the lists follow the chapter", () => {
    expect(group).toContain('{here >= 0 && !wholeWork && <p className="rpwhere" data-scope-where="">{doc.chapters[here]!.number} {doc.chapters[here]!.title}</p>}');
    expect(group).toContain('{here < 0 && !wholeWork && <p role="status" className="rpwhere">{t.noChapter}</p>}');
  });

  it("is drawn by the editor look as a two-line clamp", () => {
    const rule = css.slice(css.indexOf(".rpwhere, [data-scope-where]"));
    expect(rule).toContain("-webkit-line-clamp: 2");
    expect(rule).toContain("font-size: var(--fs-sm)");
  });
});
