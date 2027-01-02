// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { REVISION_ZERO_V5_JCS, REVISION_ZERO_V5_SHA256 } from "@/domain/document/revision-zero";
import { Nastavi } from "./Nastavi";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "" }) }));

// LM-P1-WEB: invented ids and text only.
const A1 = "20000000-0000-4000-8000-000000000001";
const body = { importId: "imp-1", manifestSha256: "a".repeat(64), source: "docx", evidenceKind: "x", fileFormat: "docx", fileName: "rad.docx", expiresAt: "2027-01-01T00:00:00.000Z", content: { nodes: [{ type: "paragraph", children: [{ text: "Jedan dva", marks: [] }] }] } };
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.restoreAllMocks(); vi.unstubAllGlobals(); push.mockReset(); });

const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement | undefined;
async function mount(calls: string[], state: string, loseOpening = false) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const call = (async (op: string) => {
    calls.push(op);
    if (op === "student.my-assignments.get") return { ok: true, status: 200, body: { assignments: [{ assignmentId: A1, title: "Seminar", courseId: A1, courseName: "Kolegij", opensAt: "2026-01-01T00:00:00.000Z", dueAt: "2027-01-05T00:00:00.000Z", workState: state }] } };
    return op === "work.imports.post" ? { ok: true, status: 201, body } : { ok: true, status: 200, body: { importId: "imp-1", eventId: "ev-1" } };
  }) as never;
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    const { pathname } = new URL(url);
    calls.push(pathname);
    if (pathname === "/api/v1/evidence/open") {
      if (loseOpening) throw new Error("offline");
      expect(JSON.parse(String(init.body))).toEqual({ assignmentId: A1, start: true, maxWorkSchemaVersion: 5 });
      const opened = vectors.find((v) => v.route === "evidence.open.post" && v.name === "opened")!.response.body;
      if (!opened || typeof opened !== "object") throw new Error("Missing open vector");
      return Response.json({
        ...opened, documentId: "w-1", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
        documentHash: REVISION_ZERO_V5_SHA256, document: btoa(REVISION_ZERO_V5_JCS),
      });
    }
    return Response.json({ workId: "w-1", rulesVersion: 1, language: "hr" });
  });
  await act(async () => { root!.render(createElement(Nastavi, { file: new File([new Uint8Array([1])], "rad.docx"), call })); });
}

describe("Nastavi pisati u Ducturi", () => {
  it("reads and sends nothing until the student asks, then starts, imports and opens the editor", async () => {
    const calls: string[] = [];
    await mount(calls, "not_started");
    expect(calls).toEqual([]);
    await act(async () => { button("Nastavi pisati u Ducturi")!.click(); });
    expect(host!.textContent).toContain("Seminar (Kolegij, rok 05. 01. 2027.)");
    await act(async () => { button("Uvezi i nastavi pisati")!.click(); });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith(`/student/radni-prostor/${A1}`));
    expect(calls).toEqual(["student.my-assignments.get", "/api/v1/evidence/open", `/api/v1/assignments/${A1}/start`, "work.imports.post", "work.imports.confirm.post"]);
  });

  it("says the Word comments were not saved and opens the editor only when asked", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} });
    Object.assign(body, { comments: [{ nodeId: "x", quote: "a", text: "Dodaj izvor.", shortened: false }] });
    await mount([], "not_started");
    await act(async () => { button("Nastavi pisati u Ducturi")!.click(); });
    await act(async () => { button("Uvezi i nastavi pisati")!.click(); });
    await vi.waitFor(() => expect(host!.querySelector("[role=status]")?.textContent).toContain("nije mogao spremiti"));
    expect(push).not.toHaveBeenCalled();
    await act(async () => { button("Otvori urednik")!.click(); });
    expect(push).toHaveBeenCalledWith(`/student/radni-prostor/${A1}`);
  });

  it("stops before metadata and import when the V5 opening is lost", async () => {
    const calls: string[] = [];
    await mount(calls, "not_started", true);
    await act(async () => { button("Nastavi pisati u Ducturi")!.click(); });
    await act(async () => { button("Uvezi i nastavi pisati")!.click(); });
    expect(host!.textContent).toContain("Trenutačno nije moguće");
    expect(calls).toEqual(["student.my-assignments.get", "/api/v1/evidence/open"]);
    expect(push).not.toHaveBeenCalled();
  });

  it("offers no assignment that already has a work, and says why", async () => {
    const calls: string[] = [];
    await mount(calls, "in_progress");
    await act(async () => { button("Nastavi pisati u Ducturi")!.click(); });
    expect(host!.textContent).toContain("Nemate zadatak bez započetog rada");
    expect(button("Uvezi i nastavi pisati")).toBeUndefined();
    expect(calls).toEqual(["student.my-assignments.get"]);
  });
});
