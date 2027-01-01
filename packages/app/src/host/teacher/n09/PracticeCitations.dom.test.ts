// @vitest-environment jsdom
// The practice copy keeps what the sheet shows for a citation and a footnote. Synthetic record: an invented source and filler text.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV3, citeAndFootnote, pasteAt, typeAt, V3_START_JCS } from "@/client/replay-record/replay-record-v3.fixture";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { N09Player } from "./ReplayPage";
import { practiceMessages as t } from "./practice.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const props = { perspective: "student", submitted: 2, practiceCurrent: () => true } as const;
const field = () => host.querySelector<HTMLElement>('#rp-practice [role="textbox"]')!;
const open = () => act(() => [...host.querySelectorAll("button")].find(b => b.textContent === t.open)!.click());

it("copies citations and footnotes as the sheet shows them, also for another example", async () => {
  const built = await buildRecordV3([[citeAndFootnote, pasteAt(3, " Rečenica."), typeAt(13, " Kraj.")]]);
  const cited = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!cited.ok) throw new Error(cited.reason);
  // As on the sheet: the citation, the footnote number in the line and the note at the foot.
  const [atoms, note] = ["[Sintetičnić 2021, 7]1", "1 Sintetična bilješka."];
  act(() => root.render(h(N09Player, { ...props, player: cited, target: { kind: "step", index: cited.total } })));
  open();
  expect(field().textContent).toBe(`${atoms} Rečenica. Kraj.${note}`);
  const select = host.querySelector<HTMLSelectElement>("#rp-practice select")!;
  expect([...select.options].map(o => Number(o.value))).toContain(cited.total - 1);
  act(() => { select.value = String(cited.total - 1); select.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(field().textContent).toBe(`${atoms} Rečenica.${note}`);
});
