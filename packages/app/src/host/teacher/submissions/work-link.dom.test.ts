// @vitest-environment jsdom
// ED-PREDAJE-PRIKAZ: a submission whose work the server names links to the teacher's work page; a row
// without a work shows no link (and no dead one). Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";

import { fakeSubmissionsPort } from "./fake-port";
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

  it("shows no link when the screen is not given where works are", async () => {
    expect((await mount(false)).querySelectorAll("a").length).toBe(0);
  });

  it("encodes the work id in the address", () => {
    expect(workHref("a/b c")).toBe("/nastavnik/rad/a%2Fb%20c");
  });
});
