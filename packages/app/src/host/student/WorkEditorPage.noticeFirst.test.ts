// @vitest-environment jsdom
// PRAVO-OBAVIJEST-PISANJE: a student who has not acknowledged the current notice never reaches the editor
// (PRODUCT §5 rule 6): /rad/<id> sends them to the notice, and the notice says what is recorded before any
// writing and offers the editor link only after the acknowledgment. Invented data.
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { studentHostHr as t } from "./i18n/messages.hr.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const replaced: string[] = [];
let noticeFirst = true;

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: (to: string) => { replaced.push(to); }, push: () => {} }), notFound: () => { throw new Error("notFound"); } }));
vi.mock("../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  browserTransport: async () => new Response("{}"),
  goToSignIn: () => {},
  createApi: () => async (op: string) => {
    if (op === "student.assignments.get") {
      return { ok: true, status: 200, body: { courses: [{ name: "Kolegij A", assignments: [{ id: ID, title: "Esej", dueAt: "2099-12-01T10:00:00Z", noticeFirst }] }] } };
    }
    if (op === "student.assignment-work.get") return { ok: true, status: 200, body: { assignments: [] } };
    return { ok: false, status: 404, code: "not_found" };
  },
}));
vi.mock("./work/requirements", () => ({ readWordRange: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; replaced.length = 0; noticeFirst = true; });

describe("the notice comes before the first writing", { timeout: 120000 }, () => {
  it("/student/nastavi-pisati with an unacknowledged notice goes to the notice and mounts no editor", async () => {
    const { WorkEditorPage } = await import("./WorkEditorPage.tsx");
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(createElement(WorkEditorPage, { assignmentId: ID })));
    for (let n = 0; n < 100 && replaced.length === 0; n += 1) await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(replaced).toEqual([`/student/zadatak/${ID}`]);
    expect(host.querySelectorAll('[contenteditable="true"], [contenteditable="plaintext-only"]').length).toBe(0);
  });

  it("the notice lists what is recorded and has no editor link until it is acknowledged", async () => {
    const { default: HostNotice } = await import("./enrol/HostNotice");
    const view = {
      assignmentId: ID, versionNo: 1, templateVersion: 2, title: "Ogledni zadatak", instructions: "Upute.", workType: "essay", evidenceProfile: "basic",
      opensAt: "2020-01-01T00:00:00.000Z", dueAt: "2099-01-01T00:00:00.000Z", aiPolicy: "prohibited", aiPurposes: [], wordMin: null, wordMax: null, acknowledgedAt: null,
    };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const props = { view, timing: "open", editorHref: "/uredivac", backHref: "/natrag", onReload: () => {}, onOpenWork: () => {} };
    await act(async () => { root!.render(createElement(HostNotice, props as never)); });
    const text = host.textContent ?? "";
    expect(text).toContain(t.student.recordedHeading);
    for (const line of Object.values(t.student.recorded)) expect(text).toContain(line);
    expect(host.querySelector('a[href="/uredivac"]')).toBeNull();
  });
});
