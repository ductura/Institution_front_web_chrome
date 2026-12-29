// @vitest-environment jsdom
// /provjera in an open page: the QR code of another receipt changes only the fragment, so the page has to hear it;
// and an answer that arrives after a newer check, or after the code was changed, is never shown for the wrong receipt.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { VerificationCode } from "@/components/public-verification/code";
import { publicVerificationHr as t } from "@/components/public-verification/messages.hr";
import type { VerificationResult } from "@/components/public-verification/verify-receipt";
import { HostContext, type HostValue } from "../../context";
import VerifyPage from "./VerifyPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOST = { base: "/aplikacija" } as unknown as HostValue;
const FIRST = { receiptId: "11111111-1111-4111-8111-111111111111", fingerprint: "a".repeat(64) };
const SECOND = { receiptId: "22222222-2222-4222-8222-222222222222", fingerprint: "b".repeat(64) };
const PRINTED = "DK7M-4Q9P-X2HT-R8VN";
const MATCHED: VerificationResult = { kind: "matched", submittedAt: "2030-01-15T10:00:00.000Z", signedAt: "2030-01-15T10:00:01.000Z", keyId: "test-key" };
const fragment = (code: VerificationCode) => `#r=${code.receiptId}&o=${code.fingerprint}`;

describe("/provjera while it is open", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  let asked: { code: VerificationCode; answer: (result: VerificationResult) => void }[];

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
    window.history.replaceState(null, "", window.location.pathname);
  });

  const open = async (hash: string) => {
    asked = [];
    window.history.replaceState(null, "", hash);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const verify = (code: VerificationCode) => new Promise<VerificationResult>((answer) => { asked.push({ code, answer }); });
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(VerifyPage, { verify }))); });
  };
  const navigate = (hash: string) => act(async () => {
    window.history.replaceState(null, "", window.location.pathname + hash);
    window.dispatchEvent(new Event("hashchange"));
  });
  const scan = (code: VerificationCode) => navigate(fragment(code));
  const answer = (index: number, result: VerificationResult) => act(async () => { asked[index]!.answer(result); });
  const fields = () => [...host.querySelectorAll<HTMLInputElement>('input:not([type="file"])')].map((input) => input.value);

  it("opens the local ZIP check without reporting a bad code or requesting a receipt", async () => {
    await open("#provjera-zapisa");
    expect(host.querySelector('#provjera-zapisa input[type="file"]')).not.toBeNull();
    expect(fields()).toEqual(["", ""]);
    expect(host.querySelector('[role="status"]')!.textContent).toBe("");
    expect(asked).toHaveLength(0);
  });

  it("clears a completed check on return to the plain page, but keeps it for the skip link", async () => {
    await open(fragment(FIRST));
    await answer(0, MATCHED);
    await navigate("#sadrzaj");
    expect(host.textContent).toContain(t.matched);
    await navigate("#provjera-zapisa");
    expect(fields()).toEqual([FIRST.receiptId, FIRST.fingerprint]);
    expect(host.textContent).toContain(t.matched);
    await navigate("");
    expect(fields()).toEqual(["", ""]);
    expect(host.querySelector('[role="status"]')!.textContent).toBe("");
    expect(host.querySelector("time")).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it("discards a pending code check when the fragment is removed", async () => {
    await open(`#k=${PRINTED}`);
    expect(host.textContent).toContain(t.pending);
    await navigate("");
    expect(fields()).toEqual(["", ""]);
    expect(host.querySelector('[role="status"]')!.textContent).toBe("");
    await answer(0, { ...MATCHED, kind: "matchedByCode" });
    expect(host.querySelector('[role="status"]')!.textContent).toBe("");
    expect(host.querySelector("time")).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it("checks a manually typed confirmation code only when the fingerprint is blank", async () => {
    await open("#");
    const type = (index: number, value: string) => act(async () => {
      const field = host.querySelectorAll("input")[index]!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const submit = () => act(async () => { host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(); });
    await type(0, PRINTED);
    await type(1, FIRST.fingerprint);
    await submit();
    expect(asked).toHaveLength(0);
    expect(host.textContent).toContain(t.invalid);
    await type(1, "");
    await submit();
    expect(asked.map(a => a.code)).toEqual([{ receiptId: PRINTED, fingerprint: "" }]);
    await answer(0, { kind: "notMatched" });
    expect(host.textContent).toContain(t.notMatched);
  });

  it("checks a printed QR code without claiming a fingerprint match, then accepts the legacy pair", async () => {
    await open(`#k=${PRINTED}`);
    expect(fields()).toEqual([PRINTED, ""]);
    expect(asked.map(a => a.code)).toEqual([{ receiptId: PRINTED, fingerprint: "" }]);
    await answer(0, { ...MATCHED, kind: "matchedByCode" });
    expect(host.textContent).toContain(t.matchedByCode);
    expect(host.textContent).not.toContain(t.matched);
    expect(host.querySelectorAll("time")).toHaveLength(2);
    await scan(FIRST);
    expect(host.textContent).not.toContain(t.matchedByCode);
    await answer(1, MATCHED);
    expect(host.textContent).toContain(t.matched);
  });

  it("never sends a mixed fragment or lets the previous code's result replace the error", async () => {
    await open(`#k=${PRINTED}`);
    await navigate(`${fragment(FIRST)}&k=${PRINTED}`);
    await answer(0, { ...MATCHED, kind: "matchedByCode" });
    expect(asked).toHaveLength(1);
    expect(fields()).toEqual(["", ""]);
    expect(host.textContent).toContain(t.invalid);
    expect(host.querySelector("time")).toBeNull();
  });

  it("fills the form with the second receipt's code and checks it", async () => {
    await open(fragment(FIRST));
    await answer(0, MATCHED);
    expect(host.textContent).toContain(t.matched);

    await scan(SECOND);
    expect(fields()).toEqual([SECOND.receiptId, SECOND.fingerprint]);
    expect(asked.map((a) => a.code)).toEqual([FIRST, SECOND]);
    expect(host.textContent).not.toContain(t.matched);
    await answer(1, { kind: "notMatched" });
    expect(host.textContent).toContain(t.notMatched);
  });

  it("does not show the first receipt's late answer for the second receipt", async () => {
    await open(fragment(FIRST));
    await scan(SECOND);
    await answer(1, { kind: "notMatched" });
    await answer(0, MATCHED);
    expect(host.textContent).toContain(t.notMatched);
    expect(host.textContent).not.toContain(t.matched);
  });

  it("does not show an answer for a code that was changed meanwhile", async () => {
    await open(fragment(FIRST));
    const input = host.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, SECOND.receiptId);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await answer(0, MATCHED);
    expect(fields()).toEqual([SECOND.receiptId, FIRST.fingerprint]);
    expect(host.textContent).not.toContain(t.matched);
  });
});
