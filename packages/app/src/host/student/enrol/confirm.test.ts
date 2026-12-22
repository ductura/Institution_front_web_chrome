// @vitest-environment jsdom
// STE-UPS-1: one field for code or QR link, and the course named before the enrolment. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { enroll } = vi.hoisted(() => ({ enroll: vi.fn() }));
vi.mock("./enroll.ts", () => ({ enroll }));

import { extractEnrolCode } from "../../shared/enrol-code";
import EnrolForm from "./EnrolForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("extractEnrolCode", () => {
  it("cleans a typed code", () => expect(extractEnrolCode(" abcd-1234 ")).toBe("ABCD1234"));
  it("reads the code of a QR link", () => {
    expect(extractEnrolCode("https://ductura.example/student/upis-u-kolegij?kod=abcd-1234")).toBe("ABCD1234");
    expect(extractEnrolCode("/student/upis-u-kolegij?kod=ABCD1234&x=1")).toBe("ABCD1234");
  });
  it("gives null for a link without a code", () => {
    expect(extractEnrolCode("https://ductura.example/student/upis-u-kolegij")).toBeNull();
    expect(extractEnrolCode("https://ductura.example/x?kod=")).toBeNull();
  });
  it("never throws on bad input", () => {
    expect(extractEnrolCode("http://")).toBeNull();
    expect(extractEnrolCode("")).toBe("");
  });
});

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

async function submit(value: string) {
  const input = host.querySelector("input") as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
}
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;

describe("confirmation before the enrolment", () => {
  it("names the course and enrols only after yes", async () => {
    const preview = vi.fn().mockResolvedValue({ kind: "found", courseName: "Ogledni seminar iz ekologije grada" });
    enroll.mockResolvedValue({ kind: "noAssignment", courseId: "c1" });
    await act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {}, preview })));
    await submit("https://ductura.example/student/upis-u-kolegij?kod=abcd-1234");
    expect(preview).toHaveBeenCalledWith("ABCD1234");
    expect(host.textContent).toContain("Ogledni seminar iz ekologije grada");
    expect(enroll).not.toHaveBeenCalled();
    await act(async () => { button("Da, upiši me").click(); });
    expect(enroll).toHaveBeenCalledWith("ABCD1234");
  });

  it("does not enrol after no, and shows the field again", async () => {
    const preview = vi.fn().mockResolvedValue({ kind: "found", courseName: "Kolegij X" });
    await act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {}, preview })));
    await submit("ABCD1234");
    await act(async () => { button("Ne, vrati me").click(); });
    expect(enroll).not.toHaveBeenCalled();
    expect(host.querySelector("input")).not.toBeNull();
  });

  it("says a refused code and does not ask for confirmation", async () => {
    const preview = vi.fn().mockResolvedValue({ kind: "invalidCode" });
    await act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {}, preview })));
    await submit("ABCD1234");
    expect(host.textContent).toContain("Kod ne postoji ili je istekao.");
    expect(host.textContent).not.toContain("Provjerite kolegij");
  });

  it("enrols straight away without the port, with the code of a link", async () => {
    enroll.mockResolvedValue({ kind: "invalidCode" });
    await act(async () => root.render(createElement(EnrolForm, { signInHref: "/prijava", navigate: () => {} })));
    await submit("https://ductura.example/x?kod=wxyz9876");
    expect(enroll).toHaveBeenCalledWith("WXYZ9876");
  });
});
