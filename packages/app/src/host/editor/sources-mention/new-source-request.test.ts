// ED-CIJELI (C-44): a scanned ISBN travels with the "new source" request; every value here is invented.
import { describe, expect, it } from "vitest";

import { EDIT_SOURCE_REQUEST, NEW_SOURCE_REQUEST, requestEditSource, requestNewSource } from "./new-source-request";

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

describe("requestEditSource (C-23)", () => {
  it("carries the source id and reports whether the list took it", () => {
    const target = new EventTarget();
    expect(requestEditSource("s1", target)).toBe(false);
    let seen: unknown;
    target.addEventListener(EDIT_SOURCE_REQUEST, (event) => { event.preventDefault(); seen = (event as CustomEvent).detail; });
    expect(requestEditSource("s1", target)).toBe(true);
    expect(seen).toEqual({ sourceId: "s1" });
  });
});

describe("requestNewSource (r.524)", () => {
  it("carries the author and year of a citation typed as text", () => {
    const target = new EventTarget();
    let seen: unknown;
    target.addEventListener(NEW_SOURCE_REQUEST, (event) => { event.preventDefault(); seen = (event as CustomEvent).detail; });
    expect(requestNewSource(target, undefined, { author: "Izmišljenić", year: 2020 })).toBe(true);
    expect(seen).toEqual({ prefill: { author: "Izmišljenić", year: 2020 } });
  });
});
