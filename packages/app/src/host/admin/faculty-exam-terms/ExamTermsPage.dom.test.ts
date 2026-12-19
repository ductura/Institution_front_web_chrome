// @vitest-environment jsdom
// ADM-ROK-1 in the browser: the page shows the proposals and the standing terms as rows and opens the add form in a dialog.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import ExamTermsPage from "./ExamTermsPage";
import type { TermsCall } from "./model";
import { proposal } from "./proposals.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const call: TermsCall = async (op) => {
  if (op === "institution.faculty-exam-term-proposals.get") return { ok: true, status: 200, body: { proposals: [proposal()] } } as never;
  if (op === "institution.faculty-exam-terms.second.get") {
    return { ok: true, status: 200, body: { terms: [{ termId: "t1", name: "Ljetni rok", startsOn: "2027-06-14", endsOn: "2027-06-25", kind: "regular", parentTermId: null }] } } as never;
  }
  return { ok: false, status: 404, code: "x" } as never;
};
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("Ispitni rokovi: stranica", () => {
  it("pokazuje prijedloge i upisane rokove kao retke, a obrazac otvara tek u prozoru", async () => {
    const page = PAGES.find((p) => p.path === "/ustanova/postavke-fakulteta") as Page;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(ExamTermsPage, { call: () => call })));
    });
    await settle();
    expect(host.querySelectorAll("[data-proposal]").length).toBe(1);
    expect(host.textContent).toContain("Ljetni rok");
    expect(host.querySelector("input")?.closest("dialog")?.hasAttribute("open") ?? false).toBe(false);
    const add = [...host.querySelectorAll("button")].find((b) => b.textContent === "Dodaj ispitni rok") as HTMLButtonElement;
    await act(async () => { add.click(); });
    expect(host.querySelector("dialog[open] input")).not.toBeNull();
    expect(host.textContent).not.toContain("izmišljeno");
  });
});
