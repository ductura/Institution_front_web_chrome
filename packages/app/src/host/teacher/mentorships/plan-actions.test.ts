import { describe, expect, it } from "vitest";

import { addStage, applyTemplate, planOutcome, type PlanCall } from "./plan-actions";
import { stubCall, type LooseReply } from "../../shared/api-call-stub";

const DOC = "izmisljeni-rad-0001";
const PLAN = { milestones: [{ id: "00000000-0000-4000-8000-000000000e01", position: 1, title: "Ogledna etapa", dueAt: null, submits: "current_version" }] };

function recorder(answer: LooseReply | Error) {
  const sent: { id: string; params: unknown; body: unknown }[] = [];
  const call = stubCall<PlanCall>(async (id, input) => {
    sent.push({ id, params: input.params, body: input.body });
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { call, sent };
}

describe("plan writes (WEB-NF6-ETAPE, MK-6)", () => {
  it("names a result only from the server's answer", () => {
    expect(planOutcome({ ok: true, status: 201, body: PLAN })).toBe("saved");
    expect(planOutcome({ ok: true, status: 201, body: { nešto: 1 } })).toBe("unknown");
    expect(planOutcome({ ok: false, status: 401, code: "unauthorized" })).toBe("signedOut");
    expect(planOutcome({ ok: false, status: 403, code: "forbidden" })).toBe("forbidden");
    expect(planOutcome({ ok: false, status: 403, code: "origin_mismatch" })).toBe("unknown");
    expect(planOutcome({ ok: false, status: 404, code: "not_found" })).toBe("notFound");
    expect(planOutcome({ ok: false, status: 409, code: "conflict" })).toBe("conflict");
    expect(planOutcome({ ok: false, status: 422, code: "invalid_input" })).toBe("invalid");
    expect(planOutcome({ ok: false, status: 503, code: "unavailable" })).toBe("unknown");
    expect(planOutcome({ ok: false, status: 0 })).toBe("unknown");
    // Refused after an unknown attempt: that attempt may have added the stage.
    expect(planOutcome({ ok: false, status: 409, code: "conflict", unconfirmed: true })).toEqual({ unknown: "other" });
    expect(planOutcome({ ok: false, status: 403, code: "forbidden", unconfirmed: true })).toEqual({ unknown: "denied" });
    expect(planOutcome({ ok: false, status: 401, code: "unauthorized", unconfirmed: true })).toBe("signedOut");
  });

  it("adds a stage with the due date only when one is given", async () => {
    const { call, sent } = recorder({ ok: true, status: 201, body: PLAN });
    expect(await addStage(call, DOC, { title: "Nacrt", submits: "current_version" })).toBe("saved");
    expect(await addStage(call, DOC, { title: "Tema", submits: "topic_text", dueAt: "2026-12-01T10:00:00.000Z" })).toBe("saved");
    expect(sent).toEqual([
      { id: "work.milestone-plan.add.post", params: { documentId: DOC }, body: { title: "Nacrt", submits: "current_version", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } },
      { id: "work.milestone-plan.add.post", params: { documentId: DOC }, body: { title: "Tema", dueAt: "2026-12-01T10:00:00.000Z", submits: "topic_text", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } },
    ]);
  });

  it("keeps the key of a stage whose answer was lost, and takes a new one for each changed field or after a refusal", async () => {
    const lost = recorder(new Error("veza prekinuta"));
    const refused = recorder({ ok: false, status: 409, code: "conflict" });
    const keyOf = async (stage: Parameters<typeof addStage>[2], by = lost) => {
      await addStage(by.call, DOC, stage);
      return (by.sent.at(-1)!.body as { requestKey: string }).requestKey;
    };
    const first = await keyOf({ title: "Nacrt", submits: "current_version" });
    expect(await keyOf({ title: "Nacrt", submits: "current_version" })).toBe(first);
    const title = await keyOf({ title: "Tema", submits: "current_version" });
    const submits = await keyOf({ title: "Tema", submits: "topic_text" });
    const due = { title: "Tema", submits: "topic_text", dueAt: "2026-12-01T10:00:00.000Z" } as const;
    const dueAt = await keyOf(due);
    expect(new Set([first, title, submits, dueAt]).size).toBe(4);
    expect(await keyOf(due, refused)).toBe(dueAt);
    expect(await keyOf(due)).not.toBe(dueAt);
  });

  it("applies the template without a body, and a thrown transport is unknown, never saved", async () => {
    const ok = recorder({ ok: true, status: 200, body: PLAN });
    expect(await applyTemplate(ok.call, DOC)).toBe("saved");
    expect(ok.sent).toEqual([{ id: "work.milestone-plan.apply-template.post", params: { documentId: DOC }, body: undefined }]);
    expect(await applyTemplate(recorder(new Error("veza prekinuta")).call, DOC)).toBe("unknown");
  });
});
