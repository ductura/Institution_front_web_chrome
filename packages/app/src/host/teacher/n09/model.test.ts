import { describe, expect, it } from "vitest";
import { n09Messages as m } from "./messages.hr";
import {
  DEFAULT_SPEED, keyAction, followingStep, parseSpeed, playable, precedingStep, realTimeOffered, sessionAt, sessionDate, sessionDay, sessionMinutes, sessionSpans, SPEEDS, sourceTag, speedLabel, stepDelay, stepsIn,
} from "./model";

describe("N-09 model", () => {
  it("plays key by key at 120 / speed ms and supports all nine replay speeds (2× by default)", () => {
    expect(SPEEDS).toEqual([0.5, 1, 2, 4, 8, 16, 32, 64, 128]);
    expect(SPEEDS.map((s) => stepDelay(s))).toEqual([240, 120, 60, 30, 15, 7.5, 3.75, 1.875, 0.9375]);
    expect(SPEEDS.slice(0, 3).map(speedLabel)).toEqual(["0,5×", "1×", "2×"]);
    expect(parseSpeed("8")).toBe(8);
    expect(parseSpeed("1")).toBe(1);
    expect(parseSpeed("5")).toBe(DEFAULT_SPEED);
    expect(parseSpeed("20")).toBe(2);
  });
  it("does not offer real time: the record has no time per change", () => {
    expect(realTimeOffered).toBe(false);
  });
  it("names sources as the prototype does", () => {
    expect(sourceTag("editor")).toEqual({ text: "upisano", typed: true });
    expect(sourceTag("paste")).toEqual({ text: "zalijepljeno", typed: false });
    // PASTE-IZVOR: the outside class is the editor's observation and carries the note that it proves no authorship.
    expect(sourceTag("paste", "word")).toEqual({ text: "zalijepljeno, editor opazio: uređivač teksta (nije dokaz autorstva)", typed: false });
    expect(sourceTag("editor", "web")).toEqual({ text: "upisano", typed: true });
    expect(sourceTag("unattributed").typed).toBe(false);
  });
  it("steps over changes from 1 and stops at both ends", () => {
    const steps = playable([0, 1, 2, 5]);
    expect(steps).toEqual([1, 2, 5]);
    expect(followingStep(steps, 2)).toBe(5);
    expect(followingStep(steps, 5)).toBeNull();
    expect(precedingStep(steps, 1)).toBeNull();
    expect(precedingStep(steps, 5)).toBe(2);
  });
  it("keeps the prototype wording", () => {
    expect(m.intro).toBe("Ovo je nastanak rada, promjenu po promjenu. Služi razgovoru o radu, ne ocjeni. Bez vremenske osi i bez trajanja.");
    expect(m.foot).toContain("Reprodukciju smijete gledati i prije predaje; student to zna iz obavijesti o zadatku.");
    expect([m.play, m.stop, m.previous, m.next]).toEqual(["Pokreni", "Zaustavi", "Prethodna promjena", "Sljedeća promjena"]);
    expect(m.sliderValue(3, 12)).toBe("Promjena 3 od 12");
    expect(m.empty).toBe("Nema promjena za prikaz: rad još nije započet.");
    expect(m.error).toBe("Promjene rada trenutačno nije moguće učitati. Pokušajte ponovno.");
  });
  it("maps shortcuts and leaves keys to fields, buttons and modified chords", () => {
    const div = { tagName: "DIV" };
    expect(keyAction(" ", div)).toBe("toggle");
    expect(keyAction("ArrowLeft", div)).toBe("previous");
    expect(keyAction("ArrowRight", div)).toBe("next");
    expect(keyAction("Home", div)).toBe("first");
    expect(keyAction("End", div)).toBe("last");
    expect(keyAction("a", div)).toBeNull();
    expect(keyAction(" ", { tagName: "BUTTON" })).toBeNull();
    // A card's title opens it with Space or Enter, so those keys are left to it.
    expect(keyAction(" ", { tagName: "SUMMARY" })).toBeNull();
    expect(keyAction("Enter", { tagName: "SUMMARY" })).toBeNull();
    expect(keyAction("ArrowRight", { tagName: "SUMMARY" })).toBe("next");
    expect(keyAction("ArrowRight", { tagName: "BUTTON" })).toBe("next");
    expect(keyAction("ArrowRight", { tagName: "INPUT" })).toBeNull();
    expect(keyAction("ArrowRight", { tagName: "SELECT" })).toBeNull();
    expect(keyAction("ArrowRight", div, { ctrl: true })).toBeNull();
  });

  it("maps the prototype's other shortcuts, with Shift only for the marks", () => {
    const div = { tagName: "DIV" };
    expect(keyAction("ArrowLeft", div, { shift: true })).toBe("previousMark");
    expect(keyAction("ArrowRight", div, { shift: true })).toBe("nextMark");
    expect(keyAction("r", div)).toBe("restart");
    expect(keyAction("R", div, { shift: true })).toBe("restart");
    expect(keyAction("/", div)).toBe("search");
    // A Croatian keyboard types / with Shift.
    expect(keyAction("/", div, { shift: true })).toBe("search");
    expect(keyAction("?", div, { shift: true })).toBe("help");
    expect(keyAction("b", div)).toBe("bookmark");
    expect(keyAction("f", div)).toBe("textOnly");
    expect(keyAction("Home", div, { shift: true })).toBeNull();
    // A button keeps Space and Enter only; the letters are free.
    expect(keyAction("/", { tagName: "BUTTON" })).toBe("search");
    expect(keyAction("Enter", { tagName: "BUTTON" })).toBeNull();
    expect(keyAction("Escape", div)).toBeNull();
  });

  it("never fires while typing and never with Ctrl, Alt or Meta", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      for (const key of ["/", "?", "b", "f", "r", " ", "Home"]) expect(keyAction(key, { tagName })).toBeNull();
    }
    expect(keyAction("b", { tagName: "DIV", isContentEditable: true } as { tagName: string })).toBeNull();
    for (const mods of [{ ctrl: true }, { alt: true }, { meta: true }]) {
      for (const key of ["/", "r", "b", "f", "?", "ArrowLeft"]) expect(keyAction(key, { tagName: "DIV" }, mods)).toBeNull();
    }
  });

  it("takes Enter only on a paragraph of the sheet", () => {
    const inParagraph = { tagName: "SPAN", closest: (s: string) => (s === "[data-node-id]" ? {} : null) };
    expect(keyAction("Enter", inParagraph)).toBe("paragraph");
    expect(keyAction("Enter", { tagName: "DIV", closest: () => null })).toBeNull();
    expect(keyAction("Enter", { tagName: "DIV" })).toBeNull();
  });
  describe("sessions (REPRO-SESIJE-WEB)", () => {
    const at = (index: number, segment: number) => ({ index, segment });
    // Segment 1 has no change (a segment with no step); sessions 1 to 3.
    const changes = [at(1, 0), at(2, 0), at(3, 2), at(4, 3), at(5, 3)];
    const session = (number: number, firstIndex: number, lastIndex: number, startedAt: string, endedAt: string) => ({ number, firstIndex, lastIndex, startedAt, endedAt });
    const sessions = [
      session(1, 0, 1, "2026-10-14T09:00:00.000Z", "2026-10-14T09:41:00.000Z"),
      session(2, 2, 2, "2026-10-15T08:02:00.000Z", "2026-10-15T08:02:00.000Z"),
      session(3, 3, 4, "2026-10-16T22:30:00.000Z", "2026-10-17T00:10:00.000Z"),
    ];
    it("gives each session the changes of its segments", () => {
      expect(sessionSpans(sessions, changes).map((s) => [s.number, s.first, s.last])).toEqual([[1, 1, 2], [2, 3, 3], [3, 4, 5]]);
    });
    it("leaves out a session with no change and keeps the record's numbers", () => {
      const spans = sessionSpans([session(1, 0, 0, "2026-10-14T09:00:00.000Z", "2026-10-14T09:00:00.000Z"), session(2, 1, 1, "2026-10-15T08:00:00.000Z", "2026-10-15T08:00:00.000Z")], [at(1, 0)]);
      expect(spans.map((s) => s.number)).toEqual([1]);
      expect(sessionSpans([], changes)).toEqual([]);
    });
    it("plays only the steps inside one session, and finds the session of a change", () => {
      const spans = sessionSpans(sessions, changes);
      expect(stepsIn([1, 2, 3, 4, 5], spans[0]!)).toEqual([1, 2]);
      expect(stepsIn([1, 2, 3, 4, 5], null)).toEqual([1, 2, 3, 4, 5]);
      expect(stepsIn([4], spans[0]!)).toEqual([]);
      const gaps = [1, 3, 3, 5, 8].map(beforeIndex => ({ beforeIndex }));
      expect(stepsIn([2, 5, 7], null, gaps)).toEqual([2, 3, 5, 7]);
      expect(stepsIn([2, 5, 7], spans[0]!, gaps)).toEqual([2]);
      expect(sessionAt(spans, 3)?.number).toBe(2);
      expect(sessionAt(spans, 99)).toBeNull();
    });
    it("gives whole minutes from the server minutes, and the day in Zagreb", () => {
      expect(sessionDate("2026-12-31T23:15:00Z")).toBe("1. 1. 2027.");
      expect(sessionMinutes(sessions[0]!)).toBe(41);
      expect(sessionMinutes(sessions[1]!)).toBeNull();
      expect(sessionMinutes(sessions[2]!)).toBe(100);
      expect(sessionDate(sessions[0]!.startedAt)).toBe("14. 10. 2026.");
      expect(sessionDate(sessions[2]!.startedAt)).toBe("17. 10. 2026.");
      expect(sessionDay(sessions[2]!.startedAt)).toBe("17. 10.");
    });
    it("words a row of the list, and keeps the old note for a record with no sessions", () => {
      expect(m.sessionRow(2, "15. 10. 2026.", "manje od minute, promjena 3")).toBe("Sesija 2: 15. 10. 2026., manje od minute, promjena 3");
      expect(m.sessionChanges(4, 5)).toBe("promjene 4 do 5");
      expect(m.jumpNote).toBe("Skok na sesiju nije dostupan: zapis ne nosi sesije.");
    });
  });
});
