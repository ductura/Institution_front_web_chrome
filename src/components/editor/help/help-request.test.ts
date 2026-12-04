// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";

import { requestHelpView } from "./help-request";

afterEach(() => undefined);

it("is taken only when a host listens, and carries the view", () => {
  expect(requestHelpView("writing")).toBe(false);
  const seen: unknown[] = [];
  const on = (e: Event) => { e.preventDefault(); seen.push((e as CustomEvent).detail); };
  document.addEventListener("ductura:editor-help", on);
  expect(requestHelpView()).toBe(true);
  document.removeEventListener("ductura:editor-help", on);
  expect(seen).toEqual(["writing"]);
});
