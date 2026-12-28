// @vitest-environment jsdom
// ED-OGL-RAD (sample `workPane`): the head of the Rad tab lists the sample's commands in its order and runs them through the page's doors.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { offerDialog } from "../commands/dialog-request";
import { SUBMIT_DIALOG_EVENT } from "../commands/submit-dialog-event";
import { offerWorkHistory } from "../commands/work-history-event";
import { WorkHead } from "./WorkHead";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let host: HTMLDivElement | null = null;
const withdraw: (() => void)[] = [];
afterEach(() => { host?.remove(); host = null; withdraw.splice(0).forEach((w) => w()); });

async function mount(readOnly = false) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => { createRoot(host!).render(createElement(WorkHead, { assignmentId: "rad-1", title: "Pokusni rad", readOnly })); });
  return host;
}
const ids = (el: HTMLElement) => [...el.querySelectorAll("[data-command]")].map((b) => b.getAttribute("data-command"));

describe("WorkHead", () => {
  it("opens with the title row and the name of the work, then every row of the sample in three groups", async () => {
    const el = await mount();
    expect(el.querySelector("h3")?.textContent).toBe("Rad");
    expect(el.textContent).toContain("Pokusni rad");
    expect(ids(el)).toEqual(["facts", "rules", "structure", "planner", "lekta", "works", "history", "changes", "compare", "origin",
      "minutes", "templates", "export", "submit", "visibility"]);
    expect([...el.querySelectorAll('[role="group"]')].map((g) => g.getAttribute("aria-label"))).toEqual(["Ovaj rad", "Povijest", "Predaja"]);
  });

  it("leaves out the submission on a work that cannot be handed in", async () => {
    expect(ids(await mount(true))).not.toContain("submit");
  });

  it("dims a row with no door on the page and runs one that has a door", async () => {
    const calls: string[] = [];
    withdraw.push(offerWorkHistory(), offerDialog("rules"));
    const onHistory = () => calls.push("history");
    document.addEventListener("ductura:work-history", onHistory);
    withdraw.push(() => document.removeEventListener("ductura:work-history", onHistory));
    const onCompare = () => calls.push("compare");
    document.addEventListener("ductura:work-compare", onCompare);
    withdraw.push(() => document.removeEventListener("ductura:work-compare", onCompare));
    const el = await mount();
    const row = (id: string) => el.querySelector<HTMLButtonElement>(`[data-command="${id}"]`)!;
    expect(row("planner").getAttribute("aria-disabled")).toBeNull();
    expect(row("lekta").getAttribute("aria-disabled")).toBe("true");
    expect(row("history").getAttribute("aria-disabled")).toBeNull();
    await act(async () => { row("history").click(); });
    expect(calls).toEqual(["history"]);
    await act(async () => { row("compare").click(); });
    expect(calls).toEqual(["history", "compare"]);
  });

  it("opens a window of its own for plan, minutes, templates and origin, and no row is left as Uskoro", async () => {
    const el = await mount();
    expect(el.textContent).not.toContain("Uskoro");
    const cases: [string, string, string][] = [
      ["planner", "Moj plan", "Spremi plan"],
      ["minutes", "Konzultacije", "Još nema dogovorenih izmjena."],
      ["templates", "Predlošci komentara", "Pojasni pojam"],
      ["origin", "Izmjene i podrijetlo", "Nema drugih zabilježenih radnji."],
    ];
    for (const [id, heading, body] of cases) {
      await act(async () => { el.querySelector<HTMLButtonElement>(`[data-command="${id}"]`)!.click(); });
      expect(el.querySelector("dialog h2")?.textContent).toBe(heading);
      expect(el.querySelector("dialog")?.textContent).toContain(body);
      await act(async () => { el.querySelector<HTMLButtonElement>("dialog header button")!.click(); });
      expect(el.querySelector("dialog")).toBeNull();
    }
  });

  it("warns on an invalid daily goal in Moj plan", async () => {
    const el = await mount();
    await act(async () => { el.querySelector<HTMLButtonElement>('[data-command="planner"]')!.click(); });
    const save = [...el.querySelectorAll("dialog button")].find((b) => b.textContent === "Spremi plan") as HTMLButtonElement;
    await act(async () => { save.click(); });
    expect(el.querySelector("dialog [role=alert]")?.textContent).toBe("Unesi dnevni cilj od 1 do 100 000 riječi.");
  });

  it("asks for the submission dialog on Predaja rada", async () => {
    const asked = vi.fn((event: Event) => { event.preventDefault(); });
    document.addEventListener(SUBMIT_DIALOG_EVENT, asked);
    const el = await mount();
    await act(async () => { el.querySelector<HTMLButtonElement>('[data-command="submit"]')!.click(); });
    document.removeEventListener(SUBMIT_DIALOG_EVENT, asked);
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
