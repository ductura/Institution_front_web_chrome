// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { EditHoldNotice } from "./EditHoldNotice";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sheet = document.createElement("div");
document.body.append(sheet);
const root = createRoot(sheet);
const show = (held: boolean) => act(() => root.render(<EditHoldNotice held={held} />));
const said = () => document.querySelector("section[aria-label='Čekanje poslužitelja'] [role=status]");
afterEach(() => show(false));

it("keeps an empty live region outside the sheet and speaks in it only while the sheet is held", () => {
  show(false);
  expect(said()?.textContent).toBe("");
  expect(sheet.contains(said())).toBe(false);
  show(true);
  expect(said()?.textContent).toContain("Pisanje je zaključano najviše 20 sekundi.");
  show(false);
  expect(said()?.textContent).toBe("");
});

it("can be closed, and speaks again at the next hold", () => {
  show(true);
  act(() => said()?.querySelector("button")?.click());
  expect(said()?.textContent).toBe("");
  show(false);
  show(true);
  expect(said()?.textContent).toContain("Pisanje je zaključano");
});
