// @vitest-environment jsdom
// IDN-16: a language changed while the recovery codes are on screen must not remove them; they are shown only once.
// A file of its own, so the English words are not loaded yet when the language changes.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useLocale } from "../../i18n";
import { LocaleProvider } from "../../i18n/LocaleProvider";
import type { LocaleCall } from "../../i18n/interface-locale";
import type { SecondFactorPort, SecondFactorState } from "../auth/second-factor";
import { accountSecondFactorMessages as t } from "./messages.hr";
import { SecondFactorSettings } from "./SecondFactorSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => window.localStorage.clear());

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const CODES = ["ABC2-EFGH-IJKL-MNAC", "ABC3-EFGH-IJKL-MNBD"];
const STATE: SecondFactorState = { required: true, totp: "none", webauthn: false, confirmed: false, recoveryCodesLeft: 0, locked: false };
const port: SecondFactorPort = {
  read: async () => ({ kind: "ready", state: STATE }),
  enrol: async () => ({ kind: "started", secret: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", otpauthUri: "otpauth://totp/Ductura?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&issuer=Ductura" }),
  confirmEnrolment: async () => ({ kind: "codes", codes: CODES }),
  verify: async () => ({ kind: "confirmed" }),
  recover: async () => ({ kind: "failed", reason: "refused" }),
  newRecoveryCodes: async () => ({ kind: "codes", codes: CODES }),
};
const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;

function ToEnglish() {
  const { setLocale } = useLocale();
  return createElement("button", { type: "button", onClick: () => void setLocale("en") }, "to-en");
}

describe("a language change over the recovery codes", () => {
  it("keeps the codes while the English words load and after", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const click = async (name: string) => {
      const button = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(name))!;
      await act(async () => { button.click(); });
      await flush();
    };
    const codes = () => [...host.querySelectorAll("ol[aria-label] code")].map((c) => c.textContent);
    // Every change of the page between the click and the English words, so a moment without the codes is seen.
    let lost = false;
    act(() => root.render(createElement(LocaleProvider, { call, children: [
      createElement(ToEnglish, { key: "to" }), createElement(SecondFactorSettings, { key: "settings", port, studentOnly: false }),
    ] })));
    await flush();
    await click(t.start);
    const input = host.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "123456");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { host.querySelector("form")!.requestSubmit(); });
    await flush();
    expect(codes()).toEqual(CODES);

    const watcher = new MutationObserver(() => { lost ||= codes().length !== CODES.length; });
    watcher.observe(host, { childList: true, subtree: true });
    await click("to-en");
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();
    watcher.disconnect();

    expect(host.textContent).toContain("Two-step verification");
    expect(codes()).toEqual(CODES);
    expect(lost).toBe(false);
    act(() => root.unmount());
    host.remove();
  });
});
