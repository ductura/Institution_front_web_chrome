// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { offersAt } from "./PasteOffers";

describe("the place of the offers after a paste", () => {
  const offers = { top: 740 };
  it("is the foot of the sheet while the line with the caret is free there", () => {
    expect(offersAt(offers, { bottom: 520 })).toBe("foot");
  });
  it("is the top of the sheet when it would cover that line or touch it, and for a line not scrolled into view yet", () => {
    expect(offersAt(offers, { bottom: 800 })).toBe("top");
    expect(offersAt(offers, { bottom: 735 })).toBe("top");
    expect(offersAt(offers, { bottom: 870 })).toBe("top");
  });
});
