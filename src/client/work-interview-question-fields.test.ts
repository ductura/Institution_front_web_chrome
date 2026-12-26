// OC-55, OC-54: the server says how a question of the interview preparation was closed and which rubric criterion it is
// linked to. An answer is checked exactly, so a client that did not know the fields would lose the whole preparation.
// Contract vectors only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

type Entry = Record<string, unknown>;
const all = vectors as unknown as { route: string; response: { status: number; body: Entry } }[];
const ROUTES = [
  ["work.interview.get", 200],
  ["work.interview-invite.post", 200],
  ["work.interview-appointment.put", 200],
  ["work.interview-held.post", 200],
  ["work.interview-questions.post", 201],
] as const;
const CLOSING = { closedAt: "2026-12-29T10:00:00.000Z", systemError: true, reason: "Zapis nije stigao zbog prekida veze." };
const CRITERION = { rubricVersion: 0, criterionId: "izvori", title: "workingCriteria.izvori" };

const question: Entry = {
  id: "00000000-0000-4000-8000-0000000000a1", paragraphRef: null, questionText: "Kako je nastao ovaj odlomak?",
  createdAt: "2026-12-28T10:00:00.000Z", mine: true,
};

/** An answer of the route whose question carries `extra`. */
function answer(route: string, status: number, extra: Entry): Entry {
  const asked = { ...question, ...extra };
  if (status === 201) return asked;
  const { body } = all.find((v) => v.route === route && v.response.status === status)!.response;
  return { ...body, questions: [asked] };
}

describe.each(ROUTES)("the closing and the criterion of a question in %s", (route, status) => {
  const takes = (extra: Entry) => responseMatches(route, status, answer(route, status, extra), 1);

  it("takes both, either, and an older server", () => {
    for (const extra of [{ closing: CLOSING, criterion: CRITERION }, { closing: CLOSING }, { criterion: CRITERION }, {}]) {
      expect(takes(extra), JSON.stringify(extra)).toBe(true);
    }
  });

  it("refuses an incomplete one, and still any other field", () => {
    const bad: Entry[] = [
      { closing: null }, { closing: { ...CLOSING, reason: "" } }, { closing: { ...CLOSING, systemError: undefined } },
      { closing: { ...CLOSING, grade: 5 } }, { criterion: null }, { criterion: { ...CRITERION, points: 3 } },
      { criterion: { ...CRITERION, rubricVersion: -1 } }, { outcome: "x" },
    ];
    for (const extra of bad) expect(takes(JSON.parse(JSON.stringify(extra)) as Entry), JSON.stringify(extra)).toBe(false);
  });
});
