// @vitest-environment jsdom
// IDN-16: the enrolment form in the English interface. A file of its own, so the English words are not loaded yet.
// Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

const { enroll } = vi.hoisted(() => ({ enroll: vi.fn() }));
vi.mock("./enroll.ts", () => ({ enroll }));

import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { storeLocale, type LocaleCall } from "../../../i18n/interface-locale";
import EnrolForm from "./EnrolForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;

describe("the enrolment form in English", () => {
  it("writes the field, the hint and a refusal in English, and keeps the focus", async () => {
    enroll.mockResolvedValue({ kind: "invalidCode" });
    storeLocale(window.localStorage, "en");
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(LocaleProvider, { call, children: createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {} }) }));
    });
    await act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });
    await act(async () => { await vi.dynamicImportSettled(); });
    const input = host.querySelector("input")!;
    expect(input.placeholder).toBe("COURSE-CODE");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(input, "ABCD1234");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { host.querySelector("form")!.requestSubmit(); });

    const text = host.textContent ?? "";
    expect(text).toContain("Course code");
    expect(text).toContain("The code does not exist or has expired.");
    expect(text).toContain("Enter the code or paste the link");
    expect(text).not.toMatch(/Kod|Upiši/);
    expect(document.activeElement).toBe(input);
    act(() => root.unmount());
    host.remove();
  });
});
