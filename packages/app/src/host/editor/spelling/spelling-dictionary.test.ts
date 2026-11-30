// ED-PRAVOPIS (review of web#1375): the live editor lives under the host's basePath, so the dictionary must be
// one of the host's own public files and be asked for under that base, or the check ends "unavailable".
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { DICTIONARY_BASE } from "@/components/editor/spelling/engine";

import { BASE_PATH } from "../../../bases";

const hostPublic = (file: string) => fileURLToPath(new URL(`../../../../public${DICTIONARY_BASE}/${file}`, import.meta.url));

describe("the host serves the spelling dictionary", () => {
  it("has the dictionary and its licence among its own public files", () => {
    for (const file of ["hr.aff", "hr.dic", "LICENSE.txt"]) expect(existsSync(hostPublic(file)), file).toBe(true);
  });

  it("asks for it under the basePath, not at the origin's root", () => {
    const host = readFileSync(fileURLToPath(new URL("./SpellingHost.tsx", import.meta.url)), "utf8");
    expect(BASE_PATH).toBe("/aplikacija");
    expect(host).toContain("export const HOST_DICTIONARY_BASE = `${BASE_PATH}${DICTIONARY_BASE}`;");
    expect(host).toContain("load: () => loadHrSpeller(undefined, HOST_DICTIONARY_BASE)");
  });
});
