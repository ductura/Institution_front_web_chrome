// ED-CIJELI (C-44): a scanned ISBN travels with the "new source" request; every value here is invented.
import { describe, expect, it } from "vitest";

import { NEW_SOURCE_REQUEST, requestNewSource } from "./new-source-request";

describe("requestNewSource", () => {
  it("carries the identifier and reports whether a listener took it", () => {
    const target = new EventTarget();
    expect(requestNewSource(target, "9780000000002")).toBe(false);
    let seen: unknown;
    target.addEventListener(NEW_SOURCE_REQUEST, (event) => { event.preventDefault(); seen = (event as CustomEvent).detail; });
    expect(requestNewSource(target, "9780000000002")).toBe(true);
    expect(seen).toEqual({ identifier: "9780000000002" });
    expect(requestNewSource(target)).toBe(true);
  });
});
