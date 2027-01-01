import { describe, expect, it, vi } from "vitest";
import { pastDeadlines, readMilestones, readRoster, readSlots, readThesisDates, timelineEvents, todayIndex, workStatus } from "./work-timeline";

const date = "2026-11-20";
const checkpoint = { kind: "checkpoint", revision: 3, savedMinute: date + "T09:00:00Z" } as const;
const submission = { kind: "submission", revision: 3, savedMinute: date + "T09:10:00Z", afterDeadline: false } as const;
const step = { id: "00000000-0000-4000-8000-000000000001", title: "Nacrt", description: "", state: "approved", dueAt: date + "T10:00:00+02:00" } as const;
const slot = { id: "demo-termin", state: "confirmed", proposedAt: date + "T08:30:00Z", startsAt: date + "T10:00:00Z" } as const;

describe("WEB-1111 timeline", () => {
  it("chronologically combines actual requests, deadlines, versions and consultation times", () => {
    const events = timelineEvents([step, { ...step, id: "demo-bez-roka", dueAt: null }], [slot], [submission, checkpoint]);
    expect(events.map((event) => event.kind)).toEqual(["milestone", "request", "checkpoint", "submission", "confirmed"]);
    expect(events[0]).toMatchObject({ at: step.dueAt, title: step.title });
    expect(timelineEvents([], [], [])).toEqual([]);
  });

  it("puts the topic's proposals, its approval and the defence on the line with the record's dates (IDE-V5)", () => {
    const events = timelineEvents([step], [], [], {
      proposedAt: ["2026-10-01T08:00:00Z"], decision: { decision: "approved", decidedAt: "2026-10-05T08:00:00Z" },
      defenseAt: "2027-06-01T08:00:00Z",
    });
    expect(events.map((event) => [event.kind, event.at])).toEqual([
      ["topic", "2026-10-01T08:00:00Z"], ["approved", "2026-10-05T08:00:00Z"],
      ["milestone", step.dueAt], ["defence", "2027-06-01T08:00:00Z"],
    ]);
  });

  it("reads a work that is not a mentored thesis as no dates, and a failed read as unknown (IDE-V5)", async () => {
    const answers = (status: number) => ({
      baseUrl: "https://demo.example",
      fetchImpl: vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ code: status === 404 ? "not_found" : "unavailable" }, { status })),
    });
    expect(await readThesisDates("demo-rad", answers(404))).toEqual({ proposedAt: [], decision: null, defenseAt: null });
    expect(await readThesisDates("demo-rad", answers(503))).toBeNull();
  });

  it("distinguishes a checkpoint, an actual submission and unavailable data", () => {
    expect(workStatus(undefined, { versions: [checkpoint], nextBeforeRevision: null })).toBe("inProgress");
    expect(workStatus(undefined, { versions: [submission, checkpoint], nextBeforeRevision: null })).toBe("submitted");
    expect(workStatus(true, null)).toBe("submitted");
    expect(workStatus(undefined, null)).toBe("unavailable");
  });

  it("uses bodyless, scoped GETs and accepts the server's closed responses", async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ milestones: [step] }))
      .mockResolvedValueOnce(Response.json({ slots: [slot] }))
      .mockResolvedValueOnce(Response.json({ students: [] }))
      .mockResolvedValueOnce(Response.json({ slots: [{ ...slot, internalNote: "demo" }] }))
      .mockResolvedValueOnce(Response.json({ students: [] }, { status: 403 }));
    const options = { fetchImpl: transport, baseUrl: "https://demo.example" };
    expect(await readMilestones("demo/rad", options)).toEqual([step]);
    expect(await readSlots("demo/rad", options)).toEqual([slot]);
    expect(await readRoster("demo-kolegij", options)).toEqual([]);
    expect(await readSlots("demo/rad", options)).toBeNull();
    expect(await readRoster("demo-kolegij", options)).toBeNull();
    expect(transport.mock.calls.slice(0, 3).map(([url, init]) => [String(url), init?.method, init?.body])).toEqual([
      ["https://demo.example/api/v1/works/demo%2Frad/milestones", "GET", undefined],
      ["https://demo.example/api/v1/works/demo%2Frad/consultation-slots", "GET", undefined],
      ["https://demo.example/api/v1/teacher/courses/demo-kolegij/students", "GET", undefined],
    ]);
  });
});

describe("ED-CIJELI D26 today line", () => {
  const events = timelineEvents([
    { id: "a", title: "Prva", dueAt: "2026-01-10T10:00:00.000Z" }, { id: "b", title: "Druga", dueAt: "2026-03-10T10:00:00.000Z" },
  ] as never, [], []);
  const now = Date.parse("2026-02-01T00:00:00.000Z");
  it("counts the deadlines already behind and places the line before the first future event", () => {
    expect(pastDeadlines(events, now)).toBe(1);
    expect(todayIndex(events, now)).toBe(1);
    expect(todayIndex(events, Date.parse("2026-05-01T00:00:00.000Z"))).toBe(2);
    expect(todayIndex([], now)).toBeNull();
  });
});

it("puts a submission without a time on no day, but still counts it as submitted", () => {
  const withheld = { ...submission, savedMinute: null, afterDeadline: null };
  expect(timelineEvents([], [], [withheld, checkpoint]).map((event) => event.kind)).toEqual(["checkpoint"]);
  expect(workStatus(undefined, { versions: [withheld, checkpoint], nextBeforeRevision: null })).toBe("submitted");
});
