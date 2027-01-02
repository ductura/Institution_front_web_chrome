// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BibSource } from "../student/bibliography-model";
import { ExistenceCheck } from "./ExistenceCheck";
import type { ExistenceCall, ExistenceRead } from "./contract";
import { existenceHr as t } from "./messages.hr";
import { checkLiterature, MAX_QUERIES } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root;
const book = (id: string, title = id): BibSource => ({
  id, title, type: "book", label: id, raw: { id, title, type: "book", year: 2020 },
});
const found = { ok: true, status: 200, body: { verdict: "found" } };
const withdrawn = { ...found, body: { ...found.body, retraction: {
  kind: "retracted", source: "Crossref", noticeDoi: "10.5555/obavijest.1", date: "2024-02-01",
} } };
const render = (sources: BibSource[], call: unknown, extra: object = {}) => act(async () => root.render(createElement(ExistenceCheck, { ...extra,
  sources, check: (list: readonly BibSource[], signal: AbortSignal, memo: Map<string, ExistenceRead>) =>
    checkLiterature(list, call as ExistenceCall, { signal, memo }),
})));
const button = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent === text);
const click = (text: string) => act(async () => button(text)!.click());
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("rechecks the same title on request and shows a later withdrawal for both duplicates", async () => {
  const call = vi.fn().mockResolvedValueOnce(found).mockResolvedValueOnce(withdrawn);
  await render([book("A"), book("B", "A")], call);
  expect(call).not.toHaveBeenCalled();
  expect(host.textContent).toContain(t.cache);
  await click(t.run);
  expect(call).toHaveBeenCalledTimes(1);
  expect(host.textContent).not.toContain("Rad je povučen.");
  expect(button(t.resume)).toBeUndefined();
  await click(t.again);
  expect(call).toHaveBeenCalledTimes(2);
  expect([...host.querySelectorAll("li")].map(li => li.textContent)).toEqual([
    expect.stringContaining("Rad je povučen."), expect.stringContaining("Rad je povučen."),
  ]);
});

it("resumes beyond the query limit separately from starting a fresh check", async () => {
  const call = vi.fn().mockResolvedValue(found);
  await render(Array.from({ length: MAX_QUERIES + 1 }, (_, i) => book("Knjiga " + i)), call);
  await click(t.run);
  expect(call).toHaveBeenCalledTimes(MAX_QUERIES);
  await click(t.resume);
  expect(call).toHaveBeenCalledTimes(MAX_QUERIES + 1);
  expect(button(t.resume)).toBeUndefined();
  await click(t.again);
  expect(call).toHaveBeenCalledTimes(2 * MAX_QUERIES + 1);
  expect(button(t.resume)).toBeDefined();
});

it.each(["stop", "change"])("ignores an earlier answer after %s, including on continuation", async action => {
  let release!: () => void;
  const call = vi.fn().mockReturnValueOnce(new Promise(resolve => { release = () => resolve(found); }))
    .mockResolvedValueOnce(withdrawn).mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValue(found);
  await render([book("A"), book("B")], call);
  await click(t.run);
  if (action === "stop") await click(t.stop);
  else await render([book("A"), book("C")], call);
  await click(t.run);
  await act(async () => release());
  expect(host.textContent).toContain("Rad je povučen.");
  await click(t.resume);
  expect(call).toHaveBeenCalledTimes(4);
  expect(host.textContent).toContain("Rad je povučen.");
});

it("shows where the work cites a source that was not found and takes the student there", async () => {
  const missing = { ok: true, status: 200, body: { verdict: "not-found" } };
  const jumped: number[] = [];
  await render([book("A")], vi.fn().mockResolvedValue(missing),
    { places: [{ index: 3, sourceId: "A", page: null, chapter: null, sentence: "Ogledna tvrdnja." }], onJump: (p: { index: number }) => void jumped.push(p.index) });
  await click(t.run);
  expect(host.textContent).toContain(t.citedAt(1));
  await click("Ogledna tvrdnja.");
  expect(jumped).toEqual([3]);
});

it("marks a DOI that does not exist for review beside the source criterion, with no word about blame (OC-62)", async () => {
  const call = vi.fn().mockResolvedValue({ ok: true, status: 200, body: { verdict: "not-found" } });
  const source: BibSource = { ...book("A"), raw: { id: "A", type: "book", title: "A", year: 2020, doi: "https://doi.org/10.5555/ne-postoji." } };
  const open = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  await render([source], call, { criterion: { title: "Izvori i citiranje", open } });
  await click(t.run);
  expect(call.mock.calls[0]![1].query).toMatchObject({ doi: "10.5555/ne-postoji", title: "A" });
  expect(host.textContent).toContain(t.state({ kind: "notFound" }));
  expect(host.textContent).toContain(t.criterion("Izvori i citiranje"));
  expect(host.textContent).not.toContain(t.citedAt(0));
  expect(host.textContent).not.toMatch(/krivnj|lažn|prijevar|plagij/iu);
  await click(t.openCriterion);
  expect(host.textContent).toContain(t.criterionClosed);
  await click(t.openCriterion);
  expect(host.textContent).not.toContain(t.criterionClosed);
});
