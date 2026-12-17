// @vitest-environment jsdom
// ED-PREDAJE-PRIKAZ: a submission whose work the server names links to the teacher's work page; a row
// without a work shows no link (and no dead one). Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";

import { FAKE_ROWS, fakeSubmissionsPort } from "./fake-port";
import { workHref } from "./port";
import TeacherSubmissions from "./TeacherSubmissions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function mount(withLink: boolean): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    createRoot(host).render(createElement(TeacherSubmissions, {
      port: fakeSubmissionsPort(), assignmentId: "izmisljeni-zadatak",
      names: { "5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d01": "Izmišljena Studentica" },
      ...(withLink ? { workHref: (id: string) => `/aplikacija${workHref(id)}` } : {}),
    }));
  });
  return host;
}

describe("link from a submission to the work (ED-PREDAJE-PRIKAZ)", () => {
  it("links the row that has a work to /nastavnik/rad/<id>, named by the student", async () => {
    const host = await mount(true);
    const links = [...host.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/aplikacija/nastavnik/rad/dok-izmisljeni-1"]);
    expect(links[0]?.getAttribute("aria-label")).toBe("Otvori rad: Izmišljena Studentica");
    // The version button stays beside it for both rows.
    expect(host.querySelectorAll("button[aria-label^='Otvori verziju']").length).toBe(2);
  });

  it("offers a revision-checked replay above the paper only when the submission has a document", async () => {
    const host = await mount(true);
    const cards = host.querySelectorAll<HTMLButtonElement>("button[aria-label^='Otvori verziju']");
    await act(async () => cards[0]!.click());
    const panel = host.querySelector("[data-readonly]")!;
    const trigger = [...panel.querySelectorAll("button")].find(b => b.textContent === "Reprodukcija predane verzije")!;
    expect(trigger.compareDocumentPosition(panel.querySelector("article")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(panel.querySelector("a")).toBeNull();
    await act(async () => cards[1]!.click());
    expect(host.querySelector("[data-readonly]")?.textContent).toContain("Revizija 7");
    expect(host.querySelector("[data-readonly]")?.textContent).not.toContain("Reprodukcija");
  });

  it("shows no link when the screen is not given where works are", async () => {
    expect((await mount(false)).querySelectorAll("a").length).toBe(0);
  });

  it("requires a fresh list and another explicit opening after a new revision arrives", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const row = FAKE_ROWS[0]!;
    const latest = { ...row, revision: row.revision + 1 };
    const port = fakeSubmissionsPort([latest]);
    let reads = 0;
    port.list = async () => ({ kind: "ready", rows: [reads++ === 0 ? row : latest] });
    await act(async () => root.render(createElement(TeacherSubmissions, { port, assignmentId: "a" })));
    const open = () => host.querySelector<HTMLButtonElement>("button[aria-label^='Otvori verziju']")!.click();
    await act(async () => open());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Predaja se promijenila");
    expect(host.textContent).not.toContain("Izmišljeni naslov");
    await act(async () => host.querySelector<HTMLButtonElement>('[data-readonly] button')!.click());
    expect(reads).toBe(2);
    expect(port.opened).toHaveLength(1);
    await act(async () => open());
    expect(host.querySelector("[data-readonly]")?.textContent).toContain("Izmišljeni naslov");
    expect(host.querySelector("[data-readonly]")?.textContent).toContain("Revizija " + latest.revision);
    await act(async () => root.unmount());
  });

  it("does not revive a submitted document after navigating away and back", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const port = fakeSubmissionsPort();
    const show = (assignmentId: string) => act(async () => root.render(createElement(TeacherSubmissions, { port, assignmentId })));
    await show("a");
    await act(async () => host.querySelector<HTMLButtonElement>("button[aria-label^='Otvori verziju']")!.click());
    expect(host.querySelector("[data-readonly]")?.textContent).toContain("Izmišljeni naslov");
    await show("b");
    await show("a");
    expect(host.querySelector("[data-readonly]")).toBeNull();
    expect(port.opened).toHaveLength(1);
    await act(async () => root.unmount());
  });

  it("encodes the work id in the address", () => {
    expect(workHref("a/b c")).toBe("/nastavnik/rad/a%2Fb%20c");
  });
});
