// @vitest-environment jsdom
// One invented work, real client and student card, HTTP answers from the contract.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { assert, expect, it } from "vitest";

import { createApi } from "@/client/api";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { buildPut, formOf, type GradeEntry } from "../../shared/work-grade/work-grade-model";
import { saveWorkGrade } from "../../shared/work-grade/work-grade-port";
import { StudentGrade } from "./StudentGrade";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("shows only the last published working grade when the teacher saves a later draft", async () => {
  const documentId = "izmisljeni-rad-0001";
  const vector = (route: string, name: string) => vectors.find(v => v.route === route && v.name === name)!;
  const writes = ["draft", "published", "draft-after-publication"].map(name => vector("teacher.work-grade.put", name));
  let published = false;
  let reads = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (init?.method === "PUT" && path === `/api/v1/teacher/works/${documentId}/grade`) {
      const expected = writes.shift()!;
      const { requestKey, ...body } = JSON.parse(String(init.body));
      expect(requestKey).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
      expect(body).toEqual(expected.request.body);
      if (body.publish) published = true;
      return Response.json(expected.response.body);
    }
    if (init?.method === "GET" && path === `/api/v1/works/${documentId}/grade`) {
      reads++;
      return Response.json(vector("student.work-grade.get", published ? "published" : "not-published").response.body);
    }
    return new Response(null, { status: 404 });
  };
  const call = createApi({ fetchImpl, baseUrl: "https://ductura.example.invalid" });
  const host = document.createElement("div");
  const root = createRoot(host);
  let current: GradeEntry | null = null;
  async function saveAndReopen(grade: GradeEntry["grade"], publish: boolean, reason: string) {
    const built = buildPut({ ...formOf(current), grade, publish, reason }, current);
    assert(built.ok);
    const saved = await saveWorkGrade(call, documentId, built.body);
    assert(saved.kind === "saved" && saved.current);
    current = saved.current;
    expect(current.grade).toBe(grade);
    expect(current.published).toBe(publish);
    const before = reads;
    await act(async () => {
      root.render(createElement(StudentGrade, { key: current?.id, documentId, here: "/rad", call }));
    });
    expect(reads).toBe(before + 1);
    return saved.shown;
  }

  try {
    expect(await saveAndReopen("4", false, "")).toBeNull();
    expect(host.textContent).toBe("");
    const reason = "Razlog promjene.";
    const shown = await saveAndReopen("3", true, reason);
    expect(shown?.grade).toBe("3");
    expect(host.querySelector("[role=status]")?.textContent).toBe("3 (dobar)");
    expect(host.textContent).toContain(reason);
    expect(host.textContent).toContain("Službeni upis obavlja se zasebno u Merlinu ili ISVU-u.");
    const draftReason = "Ponovni pregled.";
    expect(await saveAndReopen("5", false, draftReason)).toEqual(shown);
    expect(host.querySelector("[role=status]")?.textContent).toBe("3 (dobar)");
    expect(host.textContent).not.toContain(draftReason);
    expect(host.querySelectorAll("li")).toHaveLength(0);
    expect(writes).toHaveLength(0);
  } finally {
    act(() => root.unmount());
  }
});
