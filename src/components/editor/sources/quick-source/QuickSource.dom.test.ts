// @vitest-environment jsdom
// ED-CIJELI (C-44): a scanned ISBN is already in the identifier field. The value is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { QuickSource } from "./QuickSource";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

it("starts with the given identifier", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(QuickSource, { onClose: () => {}, onSubmit: () => {}, initialIdentifier: "9780000000002" })); });
  expect(host.querySelector("input")?.value).toBe("9780000000002");
});

it("starts with the author and year of a citation typed as text (r.524)", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(QuickSource, { onClose: () => {}, onSubmit: () => {}, prefill: { author: "Izmišljenić", year: 2020 } })); });
  const values = [...host.querySelectorAll("input")].map((i) => i.value);
  expect(values).toContain("Izmišljenić");
  expect(values).toContain("2020");
});
