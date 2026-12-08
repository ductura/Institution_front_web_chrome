import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// PERF-4: the analyses of the right panel read a settled document, and Upute does not read while it is folded away.
const read = (name: string) => readFileSync(join(__dirname, name), "utf8");

it("Pocetak and Counters read the document through useSettledValue", () => {
  const group = read("PregledGroup.tsx");
  const pocetak = group.indexOf("function Pocetak(");
  expect(pocetak).toBeGreaterThan(0);
  const home = group.slice(pocetak);
  // PERF-7-ISPRAVAK: the tools of the first screen moved to HomeTools, which settles the text with its cursor and work.
  expect(home).toContain("<HomeTools doc={doc} from={from} wholeWork={wholeWork} documentId={documentId} restMs={ANALYSIS_REST_MS}");
  expect(home).not.toMatch(/quotations\(doc,|repeatedWords\(doc,/);
  const tools = read("HomeTools.tsx");
  expect(tools).toContain("useSettledValue(placed, restMs)");
  expect(tools).toContain("const placed = useMemo(() => ({ doc, documentId }), [doc, documentId]);");
  expect(tools).toContain("scopeAt(settled.doc, restedFrom.current, wholeWork)");
  expect(group).toContain("useSettledValue(live, ANALYSIS_REST_MS)");
});

it("PERF-7: the first screen counts one step per task, not every tool in one memo", () => {
  const tools = read("HomeTools.tsx");
  expect(tools).toContain("useHomeTools(HOME_STEPS, settled.doc, counted, settled.documentId)");
  expect(tools).not.toMatch(/quotations\(|repeatedWords\(|consistency\(|sentenceStarts\(|numbersWithoutSource\(/);
  const group = read("PregledGroup.tsx");
  const home = group.slice(group.indexOf("function Pocetak("));
  expect(home).not.toMatch(/quotations\(settled|repeatedWords\(settled|consistency\(settled/);
});

it("the counters are built only while their fold is open, from one pass", () => {
  const group = read("PregledGroup.tsx");
  expect(group).toContain("onToggle={(e) => setOpen(e.currentTarget.open)}");
  expect(group).toContain("{open && <Counters");
  expect(group).toContain("scopeAndWholeCounts(doc, scope)");
  expect(group).not.toMatch(/scopeCounts\(doc, WHOLE\)/);
});

it("Upute waits much longer while its card is folded away", () => {
  const upute = read("UputeGroup.tsx");
  expect(upute).toContain("useContext(ViewShownContext)");
  expect(upute).toContain("shown ? 0 : HIDDEN_VIEW_DELAY_MS");
  expect(read("PregledGroup.tsx")).toContain("<ViewShownContext.Provider value={view === \"upute\"}>");
});
