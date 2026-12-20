// V16 (Ductus#2059, A3/A4): dates a person reads follow their region and join with a comma, never "·".
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TopicMentorView } from "./topic-mentor/section";
import { TopicStudentView } from "./topic-student/section";
import { FormsView } from "./forms/section";
import type { TopicValue } from "./topic-mentor/read";

const topic = (over: Partial<TopicValue> = {}): TopicValue => ({
  state: "approved",
  current: { version: 2, title: "Ogledna tema", summary: "", proposedAt: "2026-11-17T09:00:00Z" },
  decision: { version: 2, decision: "approved", comment: null, decidedAt: "2026-11-19T09:00:00Z" },
  history: [{ version: 2, title: "Ogledna tema", proposedAt: "2026-11-17T09:00:00Z" }],
  ...over,
} as unknown as TopicValue);

describe("topic, mentor", () => {
  const html = renderToStaticMarkup(h(TopicMentorView, { documentId: "d", role: "mentor", value: topic(), reload: vi.fn(), call: vi.fn() as never }));
  it("joins the version and the date with a comma and writes the date in the region's shape", () => {
    expect(html).toContain("Verzija 2, predloženo 17.11.2026.");
    expect(html).toContain("Verzija 2, 17.11.2026.: Ogledna tema");
    expect(html).toContain("Odobreno (Verzija 2) dana 19.11.2026.");
  });
  it("has no middle dot", () => expect(html).not.toContain("·"));
});

describe("topic, student", () => {
  it("writes the proposal date in the region's shape", () => {
    const html = renderToStaticMarkup(h(TopicStudentView, { documentId: "d", role: "student", value: topic(), reload: vi.fn(), call: vi.fn() as never } as never));
    expect(html).toContain("Verzija 2, 17.11.2026.");
    expect(html).not.toMatch(/17\. 11\./);
  });
});

describe("forms", () => {
  it("shows who changed it and the date in the region's shape", () => {
    const value = {
      forms: [{ code: "x", title: "Obrazac", state: "accepted", changedAt: "2026-11-12T09:00:00Z", changedByPart: "faculty" }],
      consent: {
        state: "withdrawn", comment: null, changedAt: "2026-11-22T09:00:00Z", requiredForSubmission: true,
        history: [{ given: false, changedAt: "2026-11-22T09:00:00Z", comment: null }],
      },
    };
    const html = renderToStaticMarkup(h(FormsView as never, { documentId: "d", role: "student", value, reload: vi.fn(), call: vi.fn() } as never));
    expect(html).toContain("Promijenio fakultet 12.11.2026.");
    expect(html).toContain("Povučena 22.11.2026.");
  });
});
