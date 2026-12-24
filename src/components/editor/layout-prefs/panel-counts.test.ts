import { describe, expect, it } from "vitest";

import { freshAlertLabel, openCommentsLabel, placesLabel } from "./panel-counts";

// ED-CIJELI §2.1 (prototype prune.js `ctxAlerts`): the alert row's line for what the mentor wrote.
describe("fresh alert label", () => {
  it("says what the mentor wrote in Croatian with the right plural", () => {
    expect(freshAlertLabel(1)).toBe("1 nova poruka ili zahtjev od mentora");
    expect(freshAlertLabel(3)).toBe("3 nove poruke ili zahtjeva od mentora");
    expect(freshAlertLabel(5)).toBe("5 novih poruka ili zahtjeva od mentora");
    expect(freshAlertLabel(21)).toBe("21 nova poruka ili zahtjev od mentora");
  });
});

describe("places label", () => {
  it("counts the marks left for later and never says they stop the submission", () => {
    expect(placesLabel(1)).toBe("1 mjesto za dopunu");
    expect(placesLabel(3)).toBe("3 mjesta za dopunu");
    expect(placesLabel(5)).toBe("5 mjesta za dopunu");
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
