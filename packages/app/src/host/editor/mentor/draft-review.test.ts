import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { draftReviewDue, midDeadline, periodOf } from "./draft-review";
import { MentorCard } from "./MentorCard";
import { stateView } from "./mentor-model";

// IDE-F4-WEB-NACRT-SREDINA-ROKA: an invented assignment open 1.–21. 12. 2026; the middle is 11. 12. at noon.
const PERIOD = { opensAt: "2026-12-01T00:00:00.000Z", dueAt: "2026-12-21T00:00:00.000Z" } as const;
const at = (iso: string) => new Date(iso);

describe("midDeadline", () => {
  it("is the middle of the period", () => {
    expect(midDeadline(PERIOD)?.toISOString()).toBe("2026-12-11T00:00:00.000Z");
  });

  it("is unknown for a missing, invalid or inverted period", () => {
    expect(midDeadline(null)).toBeNull();
    expect(midDeadline({ opensAt: null, dueAt: PERIOD.dueAt })).toBeNull();
    expect(midDeadline({ opensAt: PERIOD.opensAt, dueAt: null })).toBeNull();
    expect(midDeadline({ opensAt: "nije datum", dueAt: PERIOD.dueAt })).toBeNull();
    expect(midDeadline({ opensAt: PERIOD.dueAt, dueAt: PERIOD.opensAt })).toBeNull();
    expect(midDeadline({ opensAt: PERIOD.dueAt, dueAt: PERIOD.dueAt })).toBeNull();
  });
});

describe("draftReviewDue", () => {
  it("holds from the middle up to, not including, the deadline", () => {
    expect(draftReviewDue(PERIOD, at("2026-12-10T23:59:59.999Z"))).toBe(false);
    expect(draftReviewDue(PERIOD, at("2026-12-11T00:00:00.000Z"))).toBe(true);
    expect(draftReviewDue(PERIOD, at("2026-12-20T23:59:59.999Z"))).toBe(true);
    expect(draftReviewDue(PERIOD, at("2026-12-21T00:00:00.000Z"))).toBe(false);
    expect(draftReviewDue(PERIOD, at("2027-01-05T00:00:00.000Z"))).toBe(false);
  });

  it("never holds for an unknown period", () => {
    expect(draftReviewDue(null, at("2026-12-15T00:00:00.000Z"))).toBe(false);
    expect(draftReviewDue({ opensAt: null, dueAt: PERIOD.dueAt }, at("2026-12-15T00:00:00.000Z"))).toBe(false);
  });
});

describe("periodOf", () => {
  it("takes the period only from an available notice", () => {
    expect(periodOf({ kind: "available", view: { ...PERIOD } })).toEqual(PERIOD);
    expect(periodOf({ kind: "unavailable" })).toBeNull();
    expect(periodOf({ kind: "notFound" })).toBeNull();
    expect(periodOf({ kind: "signedOut" })).toBeNull();
  });
});

describe("stateView with the period", () => {
  const MID = at("2026-12-15T10:00:00.000Z");
  const EARLY = at("2026-12-05T10:00:00.000Z");

  it("prompts the student's unsent draft from the middle of the period", () => {
    const view = stateView("student", { kind: "draft" }, MID, PERIOD);
    expect(view.sub).toMatch(/^Prošla je polovica roka \(rok 21\. prosinca 2026\., za 6 dana\)\. Pošaljite nacrt mentoru na pregled\.$/);
    expect(view.actions).toEqual(["sendForReview"]);
  });

  it("says nothing new before the middle, without a period, or to anyone but the student", () => {
    expect(stateView("student", { kind: "draft" }, EARLY, PERIOD).sub).toBe("Još nije slan mentoru.");
    expect(stateView("student", { kind: "draft" }, MID, null).sub).toBe("Još nije slan mentoru.");
    expect(stateView("student", { kind: "draft" }, MID).sub).toBe("Još nije slan mentoru.");
    expect(stateView("teacher", { kind: "draft" }, MID, PERIOD).sub).toBe("Još nije slan mentoru.");
    expect(stateView("collaborator", { kind: "draft" }, MID, PERIOD).sub).toBe("Još nije slan mentoru.");
  });

  it("does not prompt a work already with the mentor", () => {
    const review = stateView("student", { kind: "review", round: 1, sentAt: "2026-12-12T10:00:00.000Z" }, MID, PERIOD);
    expect(review.sub).not.toContain("polovica roka");
  });

  it("is drawn by the card when the caller gives the period", () => {
    const props = {
      now: MID, seenAt: null, words: null, role: "student" as const, state: { kind: "draft" } as const,
      milestones: null, messages: [], slots: [], howText: null, prep: null, onAction: () => undefined,
    };
    expect(renderToStaticMarkup(createElement(MentorCard, { ...props, period: PERIOD }))).toContain("Prošla je polovica roka");
    expect(renderToStaticMarkup(createElement(MentorCard, props))).not.toContain("Prošla je polovica roka");
  });
});
