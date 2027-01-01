// @vitest-environment jsdom
// IDN-16: the revision review follows the interface language, and a change of language keeps an open group.
// A file of its own, so the English words are not loaded yet when the language changes. Invented data only.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { useLocale } from "../../../../i18n";
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import { RevisionReview } from "./RevisionReview";

const items = [{ id: "a", position: 1, text: "Stavka 1", steps: [{ kind: "decision", state: "returned", text: "Provjerite izvor." }] }];
vi.mock("@/client/api", () => ({ createApi: () => async () => ({ ok: true, body: { plans: [{ revision: 4, items }] } }) }));
vi.mock("@/client/comments", () => ({ listComments: async () => ({ kind: "ok", threads: [] }) }));
vi.mock("@/client/revision-due", () => ({ readRevisionDue: async () => ({ kind: "ready", returned: { round: 2 } }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((done) => setTimeout(done, 0)); });
const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;

function ToEnglish() {
  const { setLocale } = useLocale();
  return h("button", { type: "button", id: "to-en", onClick: () => void setLocale("en") });
}

it("turns English with the open group left open and the teacher's words unchanged", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(h(LocaleProvider, { call, children: [
    h(ToEnglish, { key: "to" }),
    h(RevisionReview, { key: "review", work: { documentId: "rad", revision: 6 }, assignmentId: "zadatak" }),
  ] })));
  await flush();
  expect(host.textContent).toContain("Pregled dorade 2. krug");
  const group = host.querySelector("details")!;
  await act(async () => { group.open = true; group.dispatchEvent(new Event("toggle")); });

  await act(async () => { host.querySelector<HTMLButtonElement>("#to-en")!.click(); });
  await act(async () => { await vi.dynamicImportSettled(); });
  await flush();

  expect(host.textContent).toContain("Revision review Round 2");
  expect(host.textContent).toContain("Accepted 0 of 1.");
  expect(host.querySelector("details")!.open).toBe(true);
  expect(host.textContent).toContain("Returned for revision");
  expect(host.textContent).toContain("The teacher writes – Provjerite izvor.");
  act(() => root.unmount());
  host.remove();
});
