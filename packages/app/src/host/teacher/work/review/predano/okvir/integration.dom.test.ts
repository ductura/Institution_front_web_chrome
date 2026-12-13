// @vitest-environment jsdom
// P0 (okvir): the shell inside the work review. The shell itself is stood in for; what is tested is when the review
// opens it, that the other views still open, and that a work not yet submitted keeps the old text card.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../../../../context";
import type { ReviewExtras } from "../../extras";
import type { HeaderRead, ReviewReads } from "../../read";
import ReviewPage from "../../ReviewPage";
import { reviewMessages as t } from "../../messages.hr";

vi.mock("./PredanoOkvir", () => ({
  default: (props: { onOtherView: (id: "reprodukcija" | "izvoz") => void; version: number | null }) =>
    h("div", { "data-okvir-stub": props.version ?? "x" },
      h("button", { onClick: () => props.onOtherView("reprodukcija") }, "Otvori reprodukciju"),
      h("button", { "data-izvoz": "", onClick: () => props.onOtherView("izvoz") }, "Otvori izvoz")),
}));
import { okvirMessages as ok } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const HOST = { base: "/aplikacija", page: { path: "/nastavnik/rad/[id]/pregled" }, role: "teacher" } as unknown as HostValue;
const DOCUMENT = "rad-izmisljeni-b";
const ready = (state: "predano" | "nije_predano"): HeaderRead => ({ kind: "ready", header: {
  facts: {
    studentName: "Student A", assignmentId: "00000000-0000-4000-8000-0000000000a1", state, previousId: null, nextId: null,
    receipt: state === "predano" ? { submittedAt: "2026-11-20T10:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z", afterDeadline: false, version: 3, record: null } : null,
  } as never,
  context: { course: "Kolegij A", title: "Lokalni mediji", workType: "essay", dueAt: "2026-11-30T22:59:00.000Z" },
  grade: "eligible",
} });
const reads = (read: HeaderRead): ReviewReads => ({
  header: async () => read, summary: async () => ({ kind: "notFound" }), details: async () => ({ kind: "notFound" }), thresholds: async () => ({ kind: "notFound" }),
} as unknown as ReviewReads);
const QUIET: ReviewExtras = {
  composition: async () => ({ kind: "empty" }), disputes: async () => ({ kind: "ok", disputes: [] }),
  comments: async () => ({ kind: "ok", threads: [] }), drafts: async () => ({ kind: "ready", drafts: [] }), seen: async () => ({ kind: "ready", items: [] }),
};

describe("the submitted-work view inside the review", () => {
  let root: Root | undefined;
  beforeEach(() => { window.history.replaceState(null, "", "/aplikacija/nastavnik/rad/rad-izmisljeni-b/pregled"); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (state: "predano" | "nije_predano", session: unknown) => {
    const el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => {
      root!.render(h(HostContext.Provider, { value: HOST }, h(ReviewPage, { documentId: DOCUMENT, reads: reads(ready(state)), extras: QUIET, session: session as never })));
    });
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
    return el;
  };

  it("opens the shell on the text tab of a submitted work with a session, with the version of the receipt", async () => {
    const el = await mount("predano", { tag: "a", at: 1 });
    expect(el.querySelector("[data-okvir-stub]")?.getAttribute("data-okvir-stub")).toBe("3");
  });

  it("keeps the old text card for a work not yet submitted, and without a session", async () => {
    expect((await mount("nije_predano", { tag: "a", at: 1 })).querySelector("[data-okvir-stub]")).toBeNull();
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const el = await mount("predano", null);
    expect(el.querySelector("[data-okvir-stub]")).toBeNull();
    expect(el.textContent).toContain(t.textOpen);
  });

  it("hands the other views back to the review: reprodukcija opens its tab and the address", async () => {
    const el = await mount("predano", { tag: "a", at: 1 });
    await act(async () => { (el.querySelector("[data-okvir-stub] button") as HTMLButtonElement).click(); });
    expect(window.location.search).toBe("?kartica=reprodukcija");
    expect(el.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(t.tabReplay);
  });

  it("keeps the live reader mounted only while the shell is the active surface", async () => {
    const el = await mount("predano", { tag: "a", at: 1 });
    expect(el.querySelectorAll("[data-okvir-stub]").length).toBe(1);
    await act(async () => { (el.querySelector("[data-okvir-stub] button") as HTMLButtonElement).click(); });
    expect(el.querySelector("[data-okvir-stub]")).toBeNull();
    const back = [...el.querySelectorAll("button")].find((b) => b.textContent === ok.backToWork)!;
    await act(async () => { back.click(); });
    expect(el.querySelectorAll("[data-okvir-stub]").length).toBe(1);
    expect(window.location.search).toBe("?kartica=tekst");
  });

  it("opens the classic page with the header and export for the download, and comes back", async () => {
    const el = await mount("predano", { tag: "a", at: 1 });
    await act(async () => { (el.querySelector("[data-izvoz]") as HTMLButtonElement).click(); });
    expect(el.querySelector("[data-okvir-stub]")).toBeNull();
    expect(el.querySelector("[data-review-head]")).not.toBeNull();
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === ok.backToWork)!.click(); });
    expect(el.querySelector("[data-okvir-stub]")).not.toBeNull();
  });

  it("opens a direct link to another tab without the shell", async () => {
    window.history.replaceState(null, "", "/aplikacija/nastavnik/rad/rad-izmisljeni-b/pregled?kartica=reprodukcija");
    const el = await mount("predano", { tag: "a", at: 1 });
    expect(el.querySelector("[data-okvir-stub]")).toBeNull();
    expect(el.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(t.tabReplay);
  });
});
