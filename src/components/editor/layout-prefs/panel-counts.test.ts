import { describe, expect, it } from "vitest";

import { freshAlertLabel, openCommentsLabel } from "./panel-counts";

// ED-CIJELI §2.1 (prototype prune.js `ctxAlerts`): the alert row's line for what the mentor wrote.
describe("fresh alert label", () => {
  it("says what the mentor wrote in Croatian with the right plural", () => {
    expect(freshAlertLabel(1)).toBe("1 nova poruka ili zahtjev od mentora");
    expect(freshAlertLabel(3)).toBe("3 nove poruke ili zahtjeva od mentora");
    expect(freshAlertLabel(5)).toBe("5 novih poruka ili zahtjeva od mentora");
    expect(freshAlertLabel(21)).toBe("21 nova poruka ili zahtjev od mentora");
  });
});

// ED-38 (P2-7): the phrase a screen reader hears after "Komentari". Where the count comes from (the
// comments card reporting to the right panel) is covered by e2e/brojac-komentara.spec.ts.
describe("open comments label", () => {
  it("says the count in Croatian with the right plural", () => {
    expect(openCommentsLabel(1)).toBe("1 otvoren komentar");
    expect(openCommentsLabel(3)).toBe("3 otvorena komentara");
    expect(openCommentsLabel(5)).toBe("5 otvorenih komentara");
    expect(openCommentsLabel(12)).toBe("12 otvorenih komentara");
    expect(openCommentsLabel(21)).toBe("21 otvoren komentar");
  });
});
