import { describe, expect, it } from "vitest";

import vectors from "../../document/paragraph-style-ranges-v5.vectors.json";
import type { JcsJsonValue } from "../jcs";
import { removedRangeSha256WebCrypto } from "./edit-steps-v1-browser-replayer";
import { createBrowserAcademicReplayer } from "./edit-steps-versioned-browser-replayer";

// ED-POB-117: deleting a paragraph with a named style beside the fields of §2.19 to §2.22.
describe("removed ranges with a named style", () => {
  it.each(vectors.ranges)("$name: the hash the server accepts", async ({ from, to, webSha256 }) => {
    const replayer = createBrowserAcademicReplayer(5);
    const document = await replayer.load(vectors.document as unknown as JcsJsonValue);
    expect(await removedRangeSha256WebCrypto(document, from, to)).toBe(webSha256);
  });

  it("is the server's very hash wherever the range holds the style", () => {
    const styled = vectors.ranges.filter(({ name }) => name === "styled paragraph" || name === "all four and the style");
    expect(styled).toHaveLength(2);
    for (const range of styled) expect(range.webSha256).toBe(range.removedSha256);
  });
});
