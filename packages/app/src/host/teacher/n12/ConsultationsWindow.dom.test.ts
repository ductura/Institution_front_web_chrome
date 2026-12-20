// @vitest-environment jsdom
// ED-OGL-18-ZAPISNICI: the teacher's "Konzultacije" link opens the records as a window over the work; the page
// stays as the link's href. Client calls are faked; all data is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams("zapis=nije-ovaj") }));
const client = vi.hoisted(() => ({ readConsultations: vi.fn() }));
vi.mock("../../../../../../src/client/consultation-records", async (original) => ({
  ...(await original<typeof import("../../../../../../src/client/consultation-records")>()),
  readConsultations: client.readConsultations,
  readConsultationVersions: async () => ({ versions: [], nextBeforeRevision: null }),
}));
vi.mock("../../editor/work/consult/ConsultSlots", () => ({ ConsultSlots: () => null }));

import { ConsultationsLink } from "./ConsultationsWindow";
import { n12Messages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const HREF = "/aplikacija/nastavnik/rad/izmisljeni-rad-0001/konzultacije";
const RECORD = { id: "11111111-1111-4111-8111-111111111111", heldOn: "2026-12-01", revision: 3, topic: "Ogledna tema", agreement: "Ogledni dogovor", additions: [] };

describe("ConsultationsLink", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  beforeEach(() => { router.push.mockReset(); router.replace.mockReset(); client.readConsultations.mockReset(); });
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ConsultationsLink, { href: HREF, documentId: "izmisljeni-rad-0001", children: "Konzultacije" })); });
  };
  const link = () => host.querySelector("a")!;
  const click = async (el: Element | undefined, init: MouseEventInit = {}) => {
    await act(async () => { el?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init })); });
  };
  const button = (text: string) => [...document.querySelectorAll("dialog button")].find((b) => b.textContent === text);
  const title = () => document.querySelector("dialog h2, dialog [id]")?.textContent;

  it("keeps the page as the href and opens the records in a window on a plain click", async () => {
    client.readConsultations.mockResolvedValue([RECORD]);
    await mount();
    expect(link().getAttribute("href")).toBe(HREF);
    expect(document.querySelector("dialog")).toBeNull();
    await click(link());
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(document.querySelector("dialog")?.textContent).toContain("Ogledna tema");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("moves between the list, one record and a new record inside the window without touching the URL", async () => {
    client.readConsultations.mockResolvedValue([RECORD]);
    await mount();
    await click(link());
    // The window lists records as the sample's rows (one button per record) and opens the sample's minutes form.
    await click([...document.querySelectorAll("dialog button")].find((b) => b.textContent?.includes("Ogledna tema")));
    expect(document.querySelector("dialog")?.textContent).toContain("Ogledni dogovor");
    await click(button(t.allRecords));
    await click(button(t.addMinutes));
    expect(document.querySelector("dialog")?.textContent).toContain(t.minutesAgreement);
    expect(document.querySelector("dialog")?.textContent).toContain(t.shareMinutes);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    expect(title()).toBeTruthy();
  });

  it("leaves a modifier click to the browser, so a new tab still reaches the page", async () => {
    client.readConsultations.mockResolvedValue([]);
    await mount();
    await click(link(), { ctrlKey: true });
    expect(document.querySelector("dialog")).toBeNull();
  });
});
