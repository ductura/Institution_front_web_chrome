// @vitest-environment jsdom
// EF-207: every outcome of the submission draws exactly one main action on step 4. Invented lines only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import look from "../../look/look.module.css";
import { submitText as t } from "./messages.hr";
import type { Line } from "./model";
import OutcomePanel, { type OutcomePanelProps } from "./OutcomePanel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../context", () => ({ useHost: () => ({ base: "" }) }));
vi.mock("../../../ProblemReportHelp", () => ({
  default: ({ triggerClass }: { triggerClass?: string }) => h("button", { type: "button", className: triggerClass }, "Prijavi problem"),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const IDLE = { attempt: 1, reading: false, gaveUp: false } as OutcomePanelProps["recheck"];
function mainActions(offer: Line["offer"], over: Partial<OutcomePanelProps> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const line: Line = { go: null, text: ["Ogledni ishod."], offer, retry: false, recheck: offer === "check" };
  act(() => root!.render(h(OutcomePanel, {
    page: true, line, workHref: "/w", declarationHref: "/d", checking: false, recheck: IDLE, saved: "saved",
    onBack: () => undefined, onReload: () => undefined, onRetry: () => undefined, onCheck: () => undefined, ...over,
  })));
  return [...host.querySelectorAll<HTMLElement>("button, a")]
    .filter((el) => el.dataset.tone === "primary" || el.classList.contains(look.main!)).map((el) => el.textContent);
}

it.each<[string, Line["offer"], Partial<OutcomePanelProps>, string]>([
  ["an unknown outcome", "check", {}, t.check],
  ["an unknown outcome after the last read", "check", { recheck: { ...IDLE, gaveUp: true } }, "Prijavi problem"],
  ["a refusal with the text on the server", "retryWhenSaved", {}, t.retryAgain],
  ["a refusal with text only on the device", "retryWhenSaved", { saved: "pending" }, t.openWorkspace],
  ["a newer version on the server", "reload", {}, t.reload],
  ["a submission that is not open", "back", {}, t.back],
  ["the way into the work", "workspace", {}, t.openWorkspace],
  ["a submission that is not finished", undefined, {}, t.openWorkspace],
  ["an unconfirmed declaration", "declaration", {}, t.openDeclaration],
])("%s has one main action", (_name, offer, over, action) => {
  expect(mainActions(offer, over)).toEqual([action]);
});
