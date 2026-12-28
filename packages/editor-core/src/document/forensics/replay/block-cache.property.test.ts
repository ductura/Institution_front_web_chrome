import { createHash } from "node:crypto";
import { fc, test } from "@fast-check/vitest";
import type { Node as PmNode } from "@tiptap/pm/model";
import { describe, expect, it, vi } from "vitest";

import { canonicalizeJcs, type JcsJsonValue } from "../jcs";
import { blockwiseBytes } from "./block-cache";
import { type Edit, EDIT_KINDS, errorOf, eventOf, REPLAYERS, STARTS, stepsOf, VERSIONS } from "./random-edits.fixture";

const sha256 = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");

vi.setConfig({ testTimeout: 120_000 });

/**
 * REPRO-BRZINA-WEB: a replay that keeps the blocks an event did not touch gives the same bytes after every event, and
 * the same refusal at the same place, as one that reads the whole document each time.
 */

/** The same document in new objects: nothing kept about its blocks applies to it. */
const unknownCopy = (doc: PmNode) => doc.type.schema.nodeFromJSON(doc.toJSON());
const outcome = async <T>(run: () => T | Promise<T>): Promise<{ value: T } | { error: string }> => {
  try {
    return { value: await run() };
  } catch (error) {
    return { error: errorOf(error) };
  }
};
const decoder = new TextDecoder();
const tally = { applied: 0, refused: 0, irregular: 0 };

async function compare(version: number, start: JcsJsonValue, edits: readonly Edit[]): Promise<void> {
  const replayer = REPLAYERS[version]!;
  const bytes = blockwiseBytes(replayer.toCanonical);
  const kept = (doc: PmNode) => outcome(() => decoder.decode(bytes(doc)));
  const whole = (doc: PmNode) => outcome(() => canonicalizeJcs(replayer.toCanonical(unknownCopy(doc))));
  let doc = replayer.load(start);
  expect(await kept(doc)).toEqual(await whole(doc));
  for (const edit of edits) {
    const steps = stepsOf(version, doc, edit, sha256);
    if (steps === null) continue;
    const expected = await outcome(() => replayer.apply(unknownCopy(doc), eventOf(steps)));
    const applied = await outcome(() => replayer.apply(doc, eventOf(steps)));
    if ("error" in expected) {
      expect(applied).toEqual(expected);
      tally.refused++;
      continue;
    }
    if ("error" in applied) throw new Error(`only the kept replay refuses: ${applied.error}`);
    expect(applied.value.toJSON()).toEqual(expected.value.toJSON());
    const text = await whole(expected.value);
    expect(await kept(applied.value)).toEqual(text);
    if ("error" in text) {
      tally.irregular++;
      // Half of the irregular documents stay, so that later events meet them.
      if (edit.b % 2 === 0) continue;
    }
    tally.applied++;
    doc = applied.value;
  }
}

const edits = fc.array(
  fc.record({
    kind: fc.constantFrom(...EDIT_KINDS),
    a: fc.nat({ max: 5000 }),
    b: fc.nat({ max: 5000 }),
    text: fc.constantFrom("a", "Ž", "\u{1F600}", "riječ ", '"\\', ""),
  }) as fc.Arbitrary<Edit>,
  { minLength: 1, maxLength: 25 },
);

describe("replay with kept blocks equals replay of the whole document", () => {
  for (const version of VERSIONS) {
    test.prop([fc.constantFrom(...STARTS[version]!), edits], { numRuns: 200 })(
      `v${version}: same bytes after every event, same refusal at the same place`,
      (start, list) => compare(version, start, list),
    );
  }

  it("met accepted, refused and irregular events", () => {
    expect(tally.applied).toBeGreaterThan(500);
    expect(tally.refused).toBeGreaterThan(100);
    expect(tally.irregular).toBeGreaterThan(50);
  });
});
