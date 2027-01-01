// @vitest-environment jsdom
// ED-RAD-POPIS: the consultation parts are rows of the Rad tab; each opens its part (unchanged) in a dialog. These are the
// former server-rendered cases (three parts in their loading state, the rubric replacing the working criteria), now
// reached by clicking the row.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi, beforeAll } from "vitest";

import { createApi } from "../../../../../../../src/client/api";
import { CRITERION_IDS } from "../../../../../../../src/client/teacher-working-criteria";

const client = vi.hoisted(() => ({ readConsultationList: vi.fn() }));
vi.mock("../../../../../../../src/client/consultation-records", async (original) => ({
  ...(await original<typeof import("../../../../../../../src/client/consultation-records")>()),
  readConsultationList: client.readConsultationList,
}));

import { ConsultPanel } from "./ConsultPanel";
import { preloadLazyParts } from "../../../lazy-part";

beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "11111111-1111-4111-8111-111111111111";
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

function mount(props: Partial<Parameters<typeof ConsultPanel>[0]> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(h(ConsultPanel, { documentId: ID, role: "collaborator", revision: 1, slotsCall: null, criteriaCall: null, ...props })));
  return host;
}
const row = (title: string) => [...document.body.querySelectorAll("button")].find((b) => b.querySelector("b")?.textContent === title) as HTMLButtonElement;
const open = (title: string) => act(() => { row(title).click(); });

describe("ConsultPanel rows", () => {
  it("draws three rows with icon, title, meta and chevron, and reads nothing before a click", () => {
    mount();
    for (const title of ["Konzultacije", "Zapisnik konzultacija", "Kriteriji ocjene"]) {
      expect(row(title).querySelectorAll("svg")).toHaveLength(2);
      expect(row(title).querySelector("small")?.textContent).not.toBe("");
    }
    expect(document.body.textContent).not.toContain("Učitavanje");
    expect(document.body.querySelector("dialog")).toBeNull();
  });

  // Each dialog test asserts content only the part inside renders (a fixture string or a control of that part),
  // never the dialog title, so it fails when the part does not render.
  const openAsync = async (title: string) => { await act(async () => { row(title).click(); }); };
  const dialogText = () => document.body.querySelector("dialog")?.textContent ?? "";

  it("opens the slots part in its dialog: the student's request control comes from the part", async () => {
    const slotsCall = createApi({
      baseUrl: "https://ductura.example.invalid",
      fetchImpl: async () => new Response(JSON.stringify({ slots: [] }), { status: 200, headers: { "content-type": "application/json" } }),
    });
    mount({ role: "student", slotsCall });
    await openAsync("Konzultacije");
    const buttons = [...document.body.querySelectorAll("dialog button")].map((b) => b.textContent);
    expect(buttons).toContain("Zatraži konzultacije");
  });

  it("opens the records part in its dialog: it shows the fetched record", async () => {
    client.readConsultationList.mockResolvedValue({
      kind: "ready",
      records: [{ id: "11111111-1111-4111-8111-111111111111", heldOn: "2026-12-01", revision: 1, topic: "Ogledna tema zapisa 4821", agreement: "Ogledni dogovor 7305", additions: [], confirmation: null }],
    });
    mount({ role: "teacher" });
    await openAsync("Zapisnik konzultacija");
    expect(client.readConsultationList).toHaveBeenCalled();
    expect(dialogText()).toContain("Ogledna tema zapisa 4821");
    expect(dialogText()).toContain("Ogledni dogovor 7305");
  });

  it("opens the criteria part in its dialog: it shows the fetched teacher's criteria, with no write control", async () => {
    const criteria = CRITERION_IDS.map((id) => ({ id, label: `workingCriteria.${id}`, assessment: id === "topic" ? 2 : null, note: id === "topic" ? "Ogledna napomena 5512." : null }));
    const studentCriteriaCall = vi.fn(async () => ({
      ok: true as const, status: 200,
      body: { teachers: [{ teacherId: "00000000-0000-4000-8000-0000000000a1", teacherName: { givenName: "Ogledna", familyName: "Nastavnica" }, criteria }] },
    }));
    mount({ role: "student", studentCriteriaCall });
    await openAsync("Kriteriji ocjene");
    expect(dialogText()).toContain("Nastavnik: Ogledna Nastavnica");
    expect(dialogText()).toContain("Ogledna napomena 5512.");
    expect(document.body.querySelector("dialog button:not([aria-label=Zatvori]), dialog textarea")).toBeNull();
  });

  it("with a rubric on the assignment says where the criteria are and draws no working criteria", () => {
    mount({ role: "student", byRubric: true });
    open("Kriteriji ocjene");
    const text = document.body.querySelector("dialog")?.textContent ?? "";
    expect(text).toContain("Za ovaj rad vrijede kriteriji ocjenjivanja iz uputa zadatka.");
    expect(text).not.toContain("Učitavanje kriterija…");
  });
});
