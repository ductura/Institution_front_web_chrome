// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { imageAddress } from "../../../../../../src/client/image-preview.ts";

describe("imageAddress", () => {
  it("gives a PNG or SVG its own type and exact bytes", async () => {
    expect(await imageAddress(new Uint8Array([120, 121, 122]), "image/png")).toBe("data:image/png;base64,eHl6");
    expect(await imageAddress(new Uint8Array([120, 121, 122]), "image/svg+xml")).toBe("data:image/svg+xml;base64,eHl6");
  });
  it("refuses every type an <img> preview must not show", async () => {
    for (const type of ["application/pdf", "image/jpeg", "text/html", ""]) expect(await imageAddress(new Uint8Array([1]), type)).toBeNull();
  });
});
