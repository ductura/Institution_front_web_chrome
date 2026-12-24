import { describe, expect, it } from "vitest";
import { handInOf, deadlinePassedFor, extensionPath, gapsBanner, heading, isLate, links, revisionDueText, sequence, showNotSubmittedBanner, stateLine, type Facts } from "./model";
import { workFrameMessages as text } from "./messages.hr";

const receipt = { submittedAt: "2026-11-02T08:50:00.000Z", dueAt: "2026-11-02T22:59:00.000Z", afterDeadline: false, version: 2, record: "continuous" as const };
const base: Facts = { studentName: "Student A", assignmentId: "a1", state: "predano", previousId: null, nextId: "d2", receipt };

describe("N-06 frame model", () => {
  it("heading uses the name or says it is missing", () => {
    expect(heading(base)).toBe("Student A, Rad");
    expect(heading({ studentName: null })).toBe(`${text.noName}, Rad`);
  });
  it("submitted line names time, due, version and the record", () => {
    expect(stateLine(base)).toBe("Predano 2. studenoga 2026. u 09:50, rok 2. studenoga 2026. u 23:59, verzija 2, zapis je cjelovit");
    expect(stateLine({ ...base, state: "nakon_roka", receipt: { ...receipt, afterDeadline: true, record: "with_gaps" } })).toContain(", nakon roka (rok");
    expect(stateLine({ ...base, receipt: null })).toBe(text.submittedBare(false));
  });
  it("a withheld receipt says so in words, with the version, and never that nothing was handed in", () => {
    const hidden: Facts = { ...base, receipt: null, withheld: { version: 3, record: "continuous" } };
    expect(stateLine(hidden)).toBe("Predano, vrijeme se ne prikazuje, verzija 3, zapis je cjelovit");
    expect(stateLine({ ...hidden, state: "nakon_roka", withheld: { version: 3, record: "with_gaps" } }))
      .toBe("Predano, nakon roka, vrijeme se ne prikazuje, verzija 3, zapis ima praznine");
    expect(stateLine({ ...hidden, withheld: { version: 3, record: null } })).toBe("Predano, vrijeme se ne prikazuje, verzija 3");
    expect(sequence(hidden)).toEqual(["Predano, vrijeme se ne prikazuje, verzija 3"]);
  });
  it("the hand-in keeps its version without a time, and a receipt that waits for its signature is not one yet", () => {
    expect(handInOf(base)).toBe(base.receipt);
    expect(handInOf({ receipt: null, withheld: { version: 3, record: "with_gaps" } })).toEqual({ version: 3, submittedAt: null });
    expect(handInOf({ receipt: null, withheld: { version: 3, record: null } })).toBeNull();
    expect(handInOf({ receipt: null })).toBeNull();
  });
  it("unsubmitted work is live and never gets an invented time", () => {
    expect(stateLine({ ...base, state: "nije_predano", receipt: null })).toBe(text.live);
  });
  it("sequence only lists what the server states", () => {
    expect(sequence(base)).toEqual(["Predano 2. studenoga 2026. u 09:50, verzija 2"]);
    expect(sequence({ ...base, state: "nije_predano", receipt: null })).toEqual([]);
  });
  it("F4-NAS-R16: an open return adds \"Zatražena dorada, rok\" to the sequence; no deadline says so; no return adds nothing", () => {
    const due = { round: 1, dueAt: "2026-11-20T22:59:00.000Z" };
    expect(sequence({ ...base, revisionDue: due })).toEqual([
      "Predano 2. studenoga 2026. u 09:50, verzija 2", "Zatražena dorada, rok 20. studenoga 2026. u 23:59",
    ]);
    expect(sequence({ ...base, revisionDue: { round: 1, dueAt: null } }).at(-1)).toBe(text.seqRevisionNoDue);
    expect(revisionDueText({ round: 1, dueAt: "not a date" })).toBe(text.seqRevisionNoDue);
    expect(sequence({ ...base, revisionDue: null })).toEqual(sequence(base));
    expect(sequence({ ...base, state: "nije_predano", receipt: null, revisionDue: due })).toEqual(["Zatražena dorada, rok 20. studenoga 2026. u 23:59"]);
  });
  it("submission and compare links only for a submitted work", () => {
    expect(links(base, "/w").map((l) => l.key)).toEqual(["submission", "summary", "replay", "compare", "interview", "consultations"]);
    expect(links({ ...base, state: "nije_predano" }, "/w").map((l) => l.key)).toEqual(["summary", "replay", "interview", "consultations"]);
  });
  it("gaps banner spans the earliest to the latest gap, none without gaps", () => {
    expect(gapsBanner([])).toBeNull();
    expect(gapsBanner([{ previousEndedAt: "2026-10-26T20:45:00.000Z", nextStartedAt: "2026-10-28T09:50:00.000Z" }]))
      .toContain("Od verzije 26. listopada 2026. u 21:45 do verzije 28. listopada 2026. u 10:50");
  });
  it("not-submitted banner needs a known passed deadline and links to the extension", () => {
    const open = { state: "nije_predano" as const };
    expect(showNotSubmittedBanner(open, null)).toBe(false);
    expect(showNotSubmittedBanner(open, true)).toBe(true);
    expect(extensionPath("a/1")).toBe("/nastavnik/zadatak/a%2F1/produljenje");
  });
  it("NAS-R05: the deadline comes from the course list, unknown when it is not there", () => {
    const courses = [{ assignments: [{ id: "a1", dueAt: "2026-11-02T22:59:00.000Z" }] }];
    const at = (s: string) => Date.parse(s);
    expect(deadlinePassedFor("a1", courses, at("2026-11-03T00:00:00.000Z"))).toBe(true);
    expect(deadlinePassedFor("a1", courses, at("2026-11-02T00:00:00.000Z"))).toBe(false);
    expect(deadlinePassedFor("other", courses, 0)).toBeNull();
    expect(deadlinePassedFor("a1", [{ assignments: [{ id: "a1", dueAt: "bad" }] }], 0)).toBeNull();
  });
});

describe("isLate (N-06 variant nakon-roka)", () => {
  const base = { state: "predano" as const, receipt: null };
  it("is late for the server state nakon_roka, also without a receipt", () => {
    expect(isLate({ ...base, state: "nakon_roka" })).toBe(true);
  });
  it("is late when the signed receipt says after the deadline", () => {
    const receipt = { submittedAt: "2026-11-02T10:00:00.000Z", dueAt: "2026-11-01T10:00:00.000Z", afterDeadline: true, version: 1, record: "continuous" as const };
    expect(isLate({ state: "predano", receipt })).toBe(true);
    expect(isLate({ state: "predano", receipt: { ...receipt, afterDeadline: false } })).toBe(false);
  });
  it("is never late for an unsubmitted work", () => {
    expect(isLate({ state: "nije_predano", receipt: null })).toBe(false);
  });
});
