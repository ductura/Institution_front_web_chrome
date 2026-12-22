// @vitest-environment jsdom
// ARH-B1a: the "nepotvrđen" screen. Invented codes only, no person's data.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { findForbiddenTerms } from "../../../../../scripts/forbidden-terms/terms.ts";

const enroll = vi.hoisted(() => vi.fn());
vi.mock("../student/enrol/enroll.ts", async (original) => ({ ...(await original<object>()), enroll }));

import { enrolError } from "../student/enrol/model";
import { NoRoleScreen } from "./SignInScreen";
import { signInText } from "./text";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = signInText.hr;

async function mount(onEnrolled?: () => void) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => { root.render(h(NoRoleScreen, onEnrolled ? { onEnrolled } : {})); });
  return { host, unmount: () => act(() => root.unmount()) };
}

async function submit(host: HTMLElement, code: string) {
  const input = host.querySelector("input") as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, code);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
}

describe("ARH-B1a nepotvrđen", () => {
  afterEach(() => { document.body.innerHTML = ""; enroll.mockReset(); });

  it("explains the state and offers the code, the staff note and sign-out", async () => {
    const { host, unmount } = await mount(() => {});
    const text = host.textContent ?? "";
    expect(text).toContain(t.unconfirmedTitle);
    expect(text).toContain(t.unconfirmedBody);
    expect(text).toContain(t.unconfirmedStaff);
    expect(host.querySelector("form input")).not.toBeNull();
    expect([...host.querySelectorAll("button")].some((b) => b.textContent?.includes("Odjav"))).toBe(true);
    unmount();
  });

  it("reads the session again after a successful enrolment", async () => {
    enroll.mockResolvedValue({ kind: "enrolled", courseId: "00000000-0000-4000-8000-000000000001" });
    const onEnrolled = vi.fn();
    const { host, unmount } = await mount(onEnrolled);
    await submit(host, "OGLED123");
    expect(enroll).toHaveBeenCalledWith("OGLED123");
    expect(onEnrolled).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("says the catalogue's message for a wrong code and reads nothing again", async () => {
    enroll.mockResolvedValue({ kind: "invalidCode" });
    const onEnrolled = vi.fn();
    const { host, unmount } = await mount(onEnrolled);
    await submit(host, "KRIVIKOD9");
    expect(host.textContent).toContain(enrolError({ kind: "invalidCode" })!);
    expect(onEnrolled).not.toHaveBeenCalled();
    unmount();
  });

  it("keeps the old card without the reload (the /prijava?stanje=bezuloge page)", async () => {
    const { host, unmount } = await mount();
    expect(host.querySelector("form")).toBeNull();
    unmount();
  });

  it("holds no forbidden term on the screen (Ductus PRODUCT §5)", async () => {
    const { host, unmount } = await mount(() => {});
    expect(findForbiddenTerms(host.textContent ?? "")).toEqual([]);
    unmount();
  });
});
