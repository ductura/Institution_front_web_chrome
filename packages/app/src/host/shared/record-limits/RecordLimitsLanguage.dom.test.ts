// @vitest-environment jsdom
// IDN-16: the limits of the record follow the interface language and say the same number of things in both.
// A file of its own, so the English words are not loaded yet when the language changes.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { useLocale } from "../../../i18n";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../i18n/interface-locale";
import { RecordLimits } from "./RecordLimits";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;

function ToEnglish() {
  const { setLocale } = useLocale();
  return h("button", { type: "button", onClick: () => void setLocale("en") });
}

it("turns English, keeping every line and the line about the clipboard left out where the page says it", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(h(LocaleProvider, { call, children: [
    h(ToEnglish, { key: "to" }), h(RecordLimits, { key: "all" }), h(RecordLimits, { key: "less", saysClipboard: true }),
  ] })));
  const rows = () => [...host.querySelectorAll("[data-record-limits]")].map((block) => block.querySelectorAll("li").length);
  const checkLimits = (keys: string, change: string, dictation: string) => {
    const blocks = host.querySelectorAll("[data-record-limits]");
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      const [notSeen, notShown] = block.querySelectorAll("ul");
      expect(notSeen?.textContent).toContain(keys);
      expect(notSeen?.textContent).toContain(change);
      expect(notShown?.textContent).toContain(dictation);
    }
  };
  const before = rows();
  expect(host.textContent).toContain("Što zapis ne vidi i ne pokazuje");
  checkLimits(
    "koja je tipka pritisnuta ni koliko je držana",
    "U zapisu se može vidjeti i promjena jednog znaka",
    "je li tekst generirala umjetna inteligencija. Diktiranje samo po sebi to ne dokazuje",
  );

  await act(async () => { host.querySelector("button")!.click(); });
  await act(async () => { await vi.dynamicImportSettled(); });

  expect(host.textContent).toContain("What the record does not see or show");
  expect(host.textContent).not.toContain("Što zapis");
  checkLimits(
    "which key was pressed or how long it was held",
    "The record can show a change to a single character",
    "whether AI generated the text. Dictation alone does not prove that it did",
  );
  expect(rows()).toEqual(before);
  expect(before[1]).toBe(before[0]! - 1);
  act(() => root.unmount());
  host.remove();
});
