// @vitest-environment jsdom
import { act, createElement, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";

import { lazyPart, PART_NOT_LOADED } from "./lazy-part";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => document.body.replaceChildren());

async function shown(load: () => Promise<() => string>) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const Part = lazyPart<Record<string, never>>(load);
  await act(async () => { root.render(createElement(Suspense, { fallback: null }, createElement(Part))); });
  return host;
}

test("a part that arrives is shown", async () => {
  expect((await shown(async () => () => "dio")).textContent).toBe("dio");
});

test("a part that does not arrive says so where it would stand", async () => {
  const host = await shown(() => Promise.reject(new Error("chunk")));
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(PART_NOT_LOADED);
});
