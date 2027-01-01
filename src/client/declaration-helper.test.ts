// GR-98: the optional helper on an entry of human help. Invented data.
import { describe, expect, it } from "vitest";
import { responseMatches } from "./api";
import { nextDraft } from "./declaration";
import vectors from "./migration-contract-vectors.generated.json";

type Vector = { route: string; response: { status: number; body?: unknown } };
type Entry = { kind: string; text: string; helper?: string };
type State = Parameters<typeof nextDraft>[0];

const ENTRY: Entry = { kind: "language", text: "Ogledna lektura." };

/** The first recorded 200 of the route, with one entry of help in every place that holds help. */
function withEntry(route: string, entry: object): { body: unknown; places: number } {
  let places = 0;
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (typeof value !== "object" || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => {
      if (key !== "humanHelp" || inner === null) return [key, walk(inner)];
      places += 1;
      return [key, { received: true, entries: [entry] }];
    }));
  };
  const found = (vectors as unknown as Vector[]).find((v) => v.route === route && v.response.status === 200
    && JSON.stringify(v.response.body).includes('"humanHelp":{'))!;
  return { body: walk(found.response.body), places };
}

const matches = (route: string, body: unknown) => responseMatches(route, 200, body, JSON.stringify(body).length);

describe("the helper of human help", () => {
  for (const route of ["student.declaration.put", "teacher.declaration.get"]) {
    it(`${route}: old answers pass, a known helper passes, anything else does not`, () => {
      expect(withEntry(route, ENTRY).places).toBeGreaterThan(0);
      expect(matches(route, withEntry(route, ENTRY).body)).toBe(true);
      expect(matches(route, withEntry(route, { ...ENTRY, helper: "family" }).body)).toBe(true);
      expect(matches(route, withEntry(route, { ...ENTRY, helper: "neighbour" }).body)).toBe(false);
      expect(matches(route, withEntry(route, { ...ENTRY, helperName: "x" }).body)).toBe(false);
    });
  }

  const state = (held: Entry) => ({
    submitted: false, state: "draft", version: 1, currentRevision: 1,
    currentForm: { formId: "f", formVersion: 1, formSha256: "a".repeat(64) },
    draft: { ownWork: { confirmed: false }, humanHelp: { received: true, entries: [held] },
      ai: { use: null, declaredTools: [], attachments: [], externalAttachmentIds: [] } },
  }) as unknown as State;
  const sent = (held: Entry, next?: Entry) => nextDraft(state(held),
    next === undefined ? {} : { humanHelp: { received: true, entries: [next] as never } })!.humanHelp.entries;

  it("is kept by a write that does not speak of it", () => {
    expect(sent({ ...ENTRY, helper: "company" })).toEqual([{ ...ENTRY, helper: "company" }]);
    expect(sent({ ...ENTRY, helper: "company" }, { ...ENTRY, text: "Novi opis." }))
      .toEqual([{ ...ENTRY, text: "Novi opis.", helper: "company" }]);
  });

  it("is not added to an old entry, and not carried to another kind", () => {
    expect(sent(ENTRY, ENTRY)).toStrictEqual([ENTRY]);
    expect(sent({ ...ENTRY, helper: "company" }, { ...ENTRY, kind: "content" })).toStrictEqual([{ ...ENTRY, kind: "content" }]);
  });
});
