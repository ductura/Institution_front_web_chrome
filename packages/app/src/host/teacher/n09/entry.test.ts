import { describe, expect, it } from "vitest";

import { commentReplayLink, commentReturn, historyReplayLink, replayEntry, replayLink, sessionForTarget, type ReplayTarget } from "./entry";
import { replayStart } from "./start";

const work = "/aplikacija/nastavnik/rad/abc";
const student = "/aplikacija/student/radni-prostor/zadatak";
const first = "2026-10-28T08:30:00.000Z";
const last = "2026-10-28T09:00:00.000Z";
const selected = { kind: "session", at: first } as const;
const spans = [{ number: 2, startedAt: first, endedAt: last }];
function query(href: string) { return href.slice(href.indexOf("?")); }

describe("context passed to replay", () => {
  it("carries the saved revision separately from step numbers and submission pins", () => {
    const link = "/r?iz=history&verzija=3";
    expect(historyReplayLink("/r", 3)).toBe(link);
    expect(historyReplayLink("/r?iz=history", 3)).toBe(link);
    expect(replayEntry(query(link), student, "student")).toEqual({
      from: "history", target: { kind: "revision", revision: 3 }, backHref: student + "?povijest=1",
    });
    expect(replayEntry(query(link), work, "teacher")).toEqual({
      from: "work", target: { kind: "revision", revision: 3 }, backHref: work,
    });
    for (const path of ["/r?predano=3", "/r?iz=history&promjena=1", "/r?iz=review", "//other/r", "https://other/r"]) {
      expect(historyReplayLink(path, 3)).toBeNull();
    }
    for (const revision of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) expect(historyReplayLink("/r", revision)).toBeNull();
    for (const param of ["-1", "0", "03", "1.5", "9007199254740992", "3&verzija=3", "3&promjena=1", "3&iz=history"]) {
      expect(replayEntry("?iz=history&verzija=" + param, student, "student").target).toBeNull();
      expect(replayEntry("?iz=history&verzija=" + param, work, "teacher").target).toBeNull();
    }
  });

  it("maps only the last step of the exact verified segment, even across a gap", () => {
    const changes = [0, 0, 0, 2, 2, 3].map((segment, i) => ({ index: i + 1, segment, blockIds: [] }));
    const start = (revision: number) => replayStart({ kind: "revision", revision }, changes, []);
    expect(start(1)).toEqual({ index: 3, paragraph: null });
    expect(start(2)).toBeNull();
    expect(start(3)).toEqual({ index: 5, paragraph: null });
    expect(start(4)).toEqual({ index: 6, paragraph: null });
    expect(start(5)).toBeNull();
    expect(start(0)).toBeNull();
    expect(replayStart({ kind: "revision", revision: 1 }, [], [])).toBeNull();
  });

  it("round trips all scopes without using a user supplied return URL", () => {
    const targets: ReplayTarget[] = [selected, { kind: "place", at: last }, { kind: "step", index: 340 }, { kind: "paragraph", id: "p:1" }];
    for (const target of targets) {
      const entry = replayEntry(query(replayLink(work + "/reprodukcija", "studio", target)), work, "teacher");
      expect(entry.target).toEqual(target);
      expect(entry.backHref).toBe(work + "?studio=1" + (target.kind === "paragraph" ? "&odlomak=p%3A1" : ""));
    }
    expect(replayLink("/r", "work")).toBe("/r");
    expect(replayEntry("?iz=review", work, "teacher").backHref).toBe(work + "/pregled?kartica=reprodukcija");
    expect(replayEntry(query(replayLink("/r", "review", { kind: "place", at: last })), work, "teacher").backHref)
      .toBe(work + "/pregled?kartica=reprodukcija&mjesto=2026-10-28T09%3A00%3A00.000Z");
    expect(replayEntry("?iz=comparison", work, "teacher").backHref).toBe(work + "/usporedba");
  });

  it("returns a session to a single valid work review tab", () => {
    const search = query(replayLink("/r", "review", selected, "sazetak"));
    expect(replayEntry(search, work, "teacher")).toEqual({ from: "review", target: selected, backHref: work + "/pregled?kartica=sazetak&sesija=" + encodeURIComponent(first) + "#traka-sesije" });
    for (const invalid of [search + "&kartica=tekst", "?iz=review&kartica=//example.org"]) {
      expect(replayEntry(invalid, work, "teacher").backHref).toBe(work + "/pregled?kartica=reprodukcija");
    }
  });

  it("returns a comment only within the given work and paragraph, without using its quote", () => {
    for (const role of ["student", "teacher"] as const) {
      const current = role === "student" ? student : work;
      const link = commentReplayLink(current + "/reprodukcija", "p:42", "t1")!;
      const entry = replayEntry(query(link), current, role);
      expect(entry.target).toEqual({ kind: "paragraph", id: "p:42" });
      expect(entry.backHref).toBe(current + "?odlomak=p%3A42&nit=t1");
      expect(commentReturn(query(entry.backHref))).toEqual({ paragraph: "p:42", thread: "t1" });
    }
    expect(commentReplayLink("/r", "p2", "a quote")).toBeNull();
    expect(commentReplayLink("/r", "p2?a=b", "t1")).toBeNull();
    expect(commentReturn("?odlomak=p2&nit=t1&nit=t2")).toBeNull();
    expect(commentReturn("?odlomak=p2&nit=t1&studio=1")).toBeNull();
  });

  it("preserves the selected session in both roles", () => {
    const back = "?sesija=2026-10-28T08%3A30%3A00.000Z#odabrana-sesija";
    expect(replayEntry(query(replayLink("/r", "summary", selected)), work, "teacher").backHref).toBe(work + "/sazetak" + back);
    // ED-MENTOR-POGLED: the separate teacher page is gone; an old "iz=teacherView" link returns to the work.
    expect(replayEntry("?iz=teacherView&sesija=2026-10-28T08%3A30%3A00.000Z", student, "student").backHref).toBe(student);
    expect(replayEntry(query(replayLink("/r", "receipt", selected)), student, "student").backHref).toBe(student + "/predaja/potvrda" + back);
    expect(replayEntry(query(replayLink("/r", "submitted", selected)), work, "teacher").backHref).toBe(work + back);
    expect(replayEntry("?iz=receipt", work, "teacher").backHref).toBe(work);
    expect(replayEntry("?iz=submitted", student, "student").backHref).toBe(student);
    expect(replayEntry("?iz=history", student, "student").backHref).toBe(student + "?povijest=1");
    expect(replayEntry("?iz=mentor", student, "student").backHref).toBe(student + "?usporedi=1");
    expect(replayEntry("?iz=submission", student, "student").backHref).toBe(student + "/predaja/pregled");
  });

  it("rejects cross-role, duplicate or untrusted returns and malformed targets", () => {
    for (const search of ["?iz=studio", "?iz=//other", "?iz=history&iz=history", "?backHref=/other"]) {
      expect(replayEntry(search, student, "student").backHref).toBe(student);
    }
    expect(replayEntry("?iz=teacherView", work, "teacher").backHref).toBe(work); // the removed origin falls back to the work
    for (const search of ["?promjena=-1", "?promjena=1&promjena=1", "?promjena=3&odlomak=p", "?odlomak=%2Fother", "?mjesto=2026-02-31T12:00:00.000Z"]) {
      expect(replayEntry(search, work, "teacher").target).toBeNull();
    }
    expect(replayLink("/r", "studio", { kind: "paragraph", id: "unsuitable text" })).toBe("/r?iz=studio");
  });

  it("resolves only one containing session, never the closest or an invented change", () => {
    const place = { kind: "place", at: last } as const;
    expect(sessionForTarget(selected, spans)).toBe(2);
    expect(sessionForTarget(place, spans)).toBe(2);
    expect(sessionForTarget({ kind: "session", at: last }, spans)).toBeNull();
    expect(sessionForTarget(place, [...spans, { number: 3, startedAt: last, endedAt: last }])).toBeNull();
    expect(sessionForTarget(selected, [])).toBeNull();
    expect(sessionForTarget(null, spans)).toBeNull();
  });
});
