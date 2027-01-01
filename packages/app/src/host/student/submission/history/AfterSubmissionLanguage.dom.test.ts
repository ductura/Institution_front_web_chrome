// @vitest-environment jsdom
// IDN-16: a language changed after a withdrawal keeps the withdrawal receipt and what the page said about it.
// A file of its own, so the English words are not loaded yet when the language changes. Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { useLocale } from "../../../../i18n";
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import { stubCall } from "../../../shared/api-call-stub";
import { ASSIGNMENT, fakeWithdrawServer } from "../withdraw/fake-port";
import AfterSubmission from "./AfterSubmission";
import type { HistoryCall } from "./contract";

vi.mock("../../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

afterEach(() => window.localStorage.clear());

const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });
const HISTORY = (vectors as { route: string; name: string; response: { body: unknown } }[])
  .find((v) => v.route === "student.submission-history.get" && v.name === "history")!.response.body;
const historyCall = (): HistoryCall => stubCall<HistoryCall>(async () => ({ ok: true, status: 200, body: HISTORY }));
const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;

function ToEnglish() {
  const { setLocale } = useLocale();
  return createElement("button", { type: "button", onClick: () => void setLocale("en") }, "to-en");
}

describe("a language change after a withdrawal", () => {
  it("keeps the receipt and the note, now in English", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const server = fakeWithdrawServer();
    const click = async (name: string) => {
      const button = [...document.querySelectorAll("button")].filter((b) => b.textContent === name).at(-1)!;
      await act(async () => { button.click(); });
      await flush();
    };
    const receipts = () => host.querySelectorAll('[data-testid="withdrawal-receipt"]').length;
    act(() => root.render(createElement(LocaleProvider, { call, children: [
      createElement(ToEnglish, { key: "to" }),
      createElement(AfterSubmission, {
        key: "after", assignmentId: ASSIGNMENT, deadline: "2099-12-20T22:59:00.000Z", workHref: "/a1", receiptHref: "/a1/potvrda",
        here: "/a1/potvrda", historyCall, withdrawCall: () => server.call,
      }),
    ] })));
    await flush();
    await click("Povuci predaju");
    await click("Povuci predaju");
    expect(receipts()).toBe(1);

    let lost = false;
    const watcher = new MutationObserver(() => { lost ||= receipts() !== 1; });
    watcher.observe(host, { childList: true, subtree: true });
    await click("to-en");
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();
    watcher.disconnect();

    expect(lost).toBe(false);
    const text = host.textContent!;
    expect(text).toContain("Submission withdrawn");
    expect(text).toContain("Your submission is withdrawn. You can download the withdrawal receipt.");
    expect(text).toContain("Withdrawal receipts");
    expect(text).toContain("20 December 2099");
    expect(text).toContain("My submissions");
    expect(text).toContain("Latest recorded submission.");
    expect(text).not.toMatch(/Povu[čc]|Potvrd|Posljednja zabilje|Moje predaje/);
    act(() => root.unmount());
    host.remove();
  });
});
