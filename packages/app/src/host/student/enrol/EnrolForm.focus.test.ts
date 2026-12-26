// @vitest-environment jsdom
// P-B1 / R-17: after every change of state that shows the form again, the code field has the focus. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { enroll } = vi.hoisted(() => ({ enroll: vi.fn() }));
vi.mock("./enroll.ts", () => ({ enroll }));

import EnrolForm from "./EnrolForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

const input = () => host.querySelector("input") as HTMLInputElement;
async function submitCode(value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("R-17 focus in the code field", () => {
  it("takes the focus on arrival and again after a refusal", async () => {
    enroll.mockResolvedValue({ kind: "invalidCode" });
    await act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {} })));
    expect(document.activeElement).toBe(input());
    input().blur();
    await submitCode("ABCD1234");
    expect(host.textContent).toContain("Kod ne postoji ili je istekao.");
    expect(document.activeElement).toBe(input());
  });

  it("takes the focus back after \"Upiši drugi kolegij\"", async () => {
    enroll.mockResolvedValue({ kind: "noAssignment", courseId: "c1" });
    await act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {} })));
    await submitCode("ABCD1234");
    expect(host.querySelector("input")).toBeNull();
    await act(async () => { (host.querySelector("button") as HTMLButtonElement).click(); });
    expect(document.activeElement).toBe(input());
  });
});

describe("IDN-17: a person without the student role", () => {
  const render = (onStaffEnrolled: (courseId: string) => void) =>
    act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {}, onStaffEnrolled })));

  it.each(["enrolled", "noAssignment"])("hands the course over after \"%s\", so the session is read again", async (kind) => {
    enroll.mockResolvedValue({ kind, courseId: "c1" });
    const done = vi.fn();
    await render(done);
    await submitCode("ABCD1234");
    expect(done).toHaveBeenCalledWith("c1");
  });

  it("does not say they are a student of a course they are already in", async () => {
    enroll.mockResolvedValue({ kind: "alreadyEnrolled", courseId: "c1" });
    const done = vi.fn();
    await render(done);
    await submitCode("ABCD1234");
    expect(done).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Već sudjelujete u ovom kolegiju");
    expect(host.textContent).not.toContain("upisani");
  });

  it("says why an account without the student status is refused and whom to ask", async () => {
    enroll.mockResolvedValue({ kind: "forbidden" });
    await render(() => {});
    await submitCode("ABCD1234");
    expect(host.textContent).toContain("AAI@EduHr za ovaj račun ne navodi studentski status");
    expect(host.textContent).toContain("matične ustanove");
  });
});
